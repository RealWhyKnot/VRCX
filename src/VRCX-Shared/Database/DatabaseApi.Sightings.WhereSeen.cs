namespace VRCX.Database;

#if LINUX
public
#else
internal
#endif
sealed partial class DatabaseApi
{
    public string GetUserWhereSeen(string userId, long limit)
    {
        string sightings = UserTable("instance_sightings");
        string people = UserTable("instance_sighting_people");
        return Rows($"""
            WITH {SeenSightingIds()}, seen_rows AS MATERIALIZED (
                {VisitedRows()}
                UNION ALL
                {SightedRows()}
                UNION ALL
                {FriendGpsRows()}
                UNION ALL
                {HostedRows()}
            ), friend_rows AS (
                {FriendRows()}
            ), friend_lists AS (
                SELECT kind, location, group_concat(user_id, char(31)) AS ids, group_concat(display_name, char(31)) AS names
                FROM (SELECT * FROM friend_rows ORDER BY display_name COLLATE NOCASE)
                GROUP BY kind, location
            )
            SELECT r.kind, r.location, r.first_at, r.last_at, r.times,
                COALESCE(NULLIF(r.world_name, ''), (SELECT w.name FROM cache_world w WHERE w.id = substr(r.location, 1, instr(r.location, ':') - 1)), ''),
                r.creator_id,
                COALESCE(NULLIF(CASE WHEN r.creator_id LIKE 'grp%' THEN r.group_name ELSE '' END, ''), {ResolvedName("r.creator_id")}),
                COALESCE(r.source, ''),
                COALESCE(l.ids, ''),
                COALESCE(l.names, ''),
                CASE WHEN EXISTS (SELECT 1 FROM gamelog_join_leave g WHERE g.location = r.location)
                    OR EXISTS (
                        SELECT 1 FROM {sightings} s
                        JOIN {people} p ON p.sighting_id = s.id
                        {SightingPersonOwner}
                        WHERE s.location = r.location AND {SightingPersonId} != '')
                    THEN 1 ELSE 0 END
            FROM seen_rows r
            LEFT JOIN friend_lists l ON l.kind = r.kind AND l.location = r.location
            ORDER BY r.last_at DESC
            """,
            ("@id", userId),
            ("@limit", limit));
    }

    private string SeenSightingIds()
    {
        string people = UserTable("instance_sighting_people");
        return $"""
            seen_ids AS MATERIALIZED (
                SELECT p.sighting_id AS id FROM {people} p WHERE p.user_id = @id
                UNION
                SELECT p.sighting_id FROM picture_owners o JOIN {people} p ON p.file_id = o.file_id WHERE o.user_id = @id AND p.user_id = ''
            )
            """;
    }

    private static string VisitedRows() => $"""
        SELECT * FROM (
            SELECT 'visited' AS kind, g.location, MIN(g.created_at) AS first_at, MAX(g.created_at) AS last_at,
                MAX(1, SUM(g.type = 'OnPlayerJoined')) AS times,
                (SELECT l.world_name FROM gamelog_location l WHERE l.location = g.location ORDER BY l.created_at DESC LIMIT 1) AS world_name,
                {CreatorFromLocation("g.location")} AS creator_id,
                (SELECT l.group_name FROM gamelog_location l WHERE l.location = g.location ORDER BY l.created_at DESC LIMIT 1) AS group_name,
                '' AS source
            FROM gamelog_join_leave g
            WHERE g.user_id = @id AND g.location LIKE 'wrld%:%'
            GROUP BY g.location
            ORDER BY last_at DESC
            LIMIT @limit)
        """;

    private string SightedRows() => $"""
        SELECT * FROM (
            SELECT 'sighted', s.location, MIN(s.created_at), MAX(s.created_at) AS last_at, COUNT(*),
                MAX(s.world_name), MAX(s.creator_id), '', group_concat(DISTINCT s.source)
            FROM {UserTable("instance_sightings")} s
            WHERE s.id IN (SELECT id FROM seen_ids)
            GROUP BY s.location
            ORDER BY last_at DESC
            LIMIT @limit)
        """;

    private string FriendGpsRows() => $"""
        SELECT * FROM (
            SELECT 'friend_gps', f.location, MIN(f.created_at), MAX(f.created_at) AS last_at, COUNT(*),
                MAX(f.world_name), {CreatorFromLocation("f.location")}, MAX(f.group_name), ''
            FROM {UserTable("feed_gps")} f
            WHERE f.user_id = @id AND f.location LIKE 'wrld%:%'
            GROUP BY f.location
            ORDER BY last_at DESC
            LIMIT @limit)
        """;

    private string HostedRows() => $"""
        SELECT * FROM (
            SELECT 'hosted', s.location, MIN(s.created_at), MAX(s.created_at) AS last_at, COUNT(*),
                MAX(s.world_name), @id, '', group_concat(DISTINCT s.source)
            FROM {UserTable("instance_sightings")} s
            WHERE s.creator_id = @id
            GROUP BY s.location
            ORDER BY last_at DESC
            LIMIT @limit)
        """;

    private string FriendRows()
    {
        string sightings = UserTable("instance_sightings");
        string people = UserTable("instance_sighting_people");
        return $"""
            SELECT u.kind, u.location, u.user_id, COALESCE(NULLIF(MAX(u.display_name), ''), {ResolvedName("u.user_id")}) AS display_name
            FROM (
                SELECT r.kind, r.location, {SightingPersonId} AS user_id, {SightingPersonName} AS display_name, p.is_friend
                FROM seen_rows r
                JOIN {sightings} s ON s.location = r.location AND s.id IN (SELECT id FROM seen_ids)
                JOIN {people} p ON p.sighting_id = s.id
                {SightingPersonOwner}
                WHERE r.kind = 'sighted'
                UNION ALL
                SELECT r.kind, r.location, {SightingPersonId}, {SightingPersonName}, p.is_friend
                FROM seen_rows r
                JOIN {sightings} s ON s.location = r.location AND s.creator_id = @id
                JOIN {people} p ON p.sighting_id = s.id
                {SightingPersonOwner}
                WHERE r.kind = 'hosted'
                UNION ALL
                SELECT r.kind, r.location, g.user_id, g.display_name, 0
                FROM seen_rows r
                CROSS JOIN gamelog_join_leave g ON g.location = r.location
                WHERE r.kind = 'visited'
            ) u
            WHERE u.user_id != '' AND u.user_id != @id
            GROUP BY u.kind, u.location, u.user_id
            HAVING {SightingFriendFlag("MAX(u.is_friend)", "u.user_id")} = 1
            """;
    }

    private static string CreatorFromLocation(string column) => $"""
        CASE
            WHEN instr({column}, '(usr_') > 0 THEN substr({column}, instr({column}, '(usr_') + 1, instr(substr({column}, instr({column}, '(usr_') + 1), ')') - 1)
            WHEN instr({column}, '(grp_') > 0 THEN substr({column}, instr({column}, '(grp_') + 1, instr(substr({column}, instr({column}, '(grp_') + 1), ')') - 1)
            ELSE ''
        END
        """;
}
