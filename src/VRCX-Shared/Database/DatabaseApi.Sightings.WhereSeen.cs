namespace VRCX.Database;

#if LINUX
public
#else
internal
#endif
sealed partial class DatabaseApi
{
    private const long SeenWithVisits = 500;

    public string GetUserWhereSeen(string userId, long limit) => Rows($"""
        WITH {SeenSightingIds()}, seen_rows AS (
            {VisitedRows()}
            UNION ALL
            {SightedRows()}
            UNION ALL
            {FriendGpsRows()}
            UNION ALL
            {HostedRows()}
        )
        SELECT r.kind, r.location, r.first_at, r.last_at, r.times,
            COALESCE(NULLIF(r.world_name, ''), (SELECT w.name FROM cache_world w WHERE w.id = substr(r.location, 1, instr(r.location, ':') - 1)), ''),
            r.creator_id,
            COALESCE(NULLIF(CASE WHEN r.creator_id LIKE 'grp%' THEN r.group_name ELSE '' END, ''), {ResolvedName("r.creator_id")}),
            COALESCE(r.source, ''), r.mutuals
        FROM seen_rows r
        ORDER BY r.last_at DESC
        """,
        ("@id", userId),
        ("@limit", limit));

    public string GetUserSeenWith(string userId, string selfId, long limit)
    {
        string people = UserTable("instance_sighting_people");
        return Rows($"""
            WITH {SeenSightingIds()}, visits AS MATERIALIZED (
                SELECT location, created_at, time FROM gamelog_join_leave
                WHERE user_id = @id AND type = 'OnPlayerLeft'
                ORDER BY created_at DESC
                LIMIT @visits
            ), together AS (
                SELECT COALESCE(NULLIF(p.user_id, ''), o.user_id) AS user_id,
                    COALESCE(NULLIF(p.display_name, ''), o.display_name) AS display_name,
                    s.location, s.created_at
                FROM seen_ids i
                JOIN {UserTable("instance_sightings")} s ON s.id = i.id
                JOIN {people} p ON p.sighting_id = s.id
                LEFT JOIN picture_owners o ON p.user_id = '' AND o.file_id = p.file_id
                UNION ALL
                SELECT g.user_id, g.display_name, g.location, g.created_at
                FROM visits v
                JOIN gamelog_join_leave g ON g.location = v.location
                WHERE g.type = 'OnPlayerLeft'
                    AND julianday(g.created_at) > julianday(v.created_at) - v.time / 86400000.0
                    AND julianday(g.created_at) - g.time / 86400000.0 < julianday(v.created_at)
            )
            SELECT user_id, MAX(display_name), COUNT(DISTINCT location) AS places, MAX(created_at)
            FROM together
            WHERE user_id IS NOT NULL AND user_id != '' AND user_id != @id AND user_id != @self
            GROUP BY user_id
            ORDER BY places DESC, MAX(created_at) DESC
            LIMIT @limit
            """,
            ("@id", userId),
            ("@self", selfId),
            ("@visits", SeenWithVisits),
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
                '' AS source, 0 AS mutuals
            FROM gamelog_join_leave g
            WHERE g.user_id = @id AND g.location LIKE 'wrld%:%'
            GROUP BY g.location
            ORDER BY last_at DESC
            LIMIT @limit)
        """;

    private string SightedRows() => $"""
        SELECT * FROM (
            SELECT 'sighted', s.location, MIN(s.created_at), MAX(s.created_at) AS last_at, COUNT(*),
                MAX(s.world_name), MAX(s.creator_id), '', group_concat(DISTINCT s.source),
                MAX((SELECT COUNT(*) FROM {UserTable("instance_sighting_people")} f WHERE f.sighting_id = s.id AND f.is_friend = 1 AND f.user_id != @id))
            FROM {UserTable("instance_sightings")} s
            WHERE s.id IN (SELECT id FROM seen_ids)
            GROUP BY s.location
            ORDER BY last_at DESC
            LIMIT @limit)
        """;

    private string FriendGpsRows() => $"""
        SELECT * FROM (
            SELECT 'friend_gps', f.location, MIN(f.created_at), MAX(f.created_at) AS last_at, COUNT(*),
                MAX(f.world_name), {CreatorFromLocation("f.location")}, MAX(f.group_name), '', 0
            FROM {UserTable("feed_gps")} f
            WHERE f.user_id = @id AND f.location LIKE 'wrld%:%'
            GROUP BY f.location
            ORDER BY last_at DESC
            LIMIT @limit)
        """;

    private string HostedRows() => $"""
        SELECT * FROM (
            SELECT 'hosted', s.location, MIN(s.created_at), MAX(s.created_at) AS last_at, COUNT(*),
                MAX(s.world_name), @id, '', group_concat(DISTINCT s.source),
                MAX((SELECT COUNT(*) FROM {UserTable("instance_sighting_people")} f WHERE f.sighting_id = s.id AND f.is_friend = 1))
            FROM {UserTable("instance_sightings")} s
            WHERE s.creator_id = @id
            GROUP BY s.location
            ORDER BY last_at DESC
            LIMIT @limit)
        """;

    private static string CreatorFromLocation(string column) => $"""
        CASE
            WHEN instr({column}, '(usr_') > 0 THEN substr({column}, instr({column}, '(usr_') + 1, instr(substr({column}, instr({column}, '(usr_') + 1), ')') - 1)
            WHEN instr({column}, '(grp_') > 0 THEN substr({column}, instr({column}, '(grp_') + 1, instr(substr({column}, instr({column}, '(grp_') + 1), ')') - 1)
            ELSE ''
        END
        """;
}
