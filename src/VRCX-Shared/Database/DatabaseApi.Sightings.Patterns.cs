namespace VRCX.Database;

#if LINUX
public
#else
internal
#endif
sealed partial class DatabaseApi
{
    public string GetTopInstanceHosts(long limit)
    {
        string sightings = UserTable("instance_sightings");
        string people = UserTable("instance_sighting_people");
        string worldIdExpr = "CASE WHEN s.world_id != '' THEN s.world_id WHEN instr(s.location, ':') > 0 THEN substr(s.location, 1, instr(s.location, ':') - 1) ELSE s.location END";
        return Rows($"""
            WITH grouped AS (
                SELECT s.creator_id,
                    COUNT(*) AS sighting_count,
                    COUNT(DISTINCT NULLIF({worldIdExpr}, '')) AS unique_world_count,
                    SUM(CASE WHEN EXISTS (SELECT 1 FROM {people} p WHERE p.sighting_id = s.id AND p.is_friend = 1) THEN 1 ELSE 0 END) AS friend_sighting_count,
                    MAX(s.created_at) AS last_seen
                FROM {sightings} s
                WHERE s.creator_id != ''
                GROUP BY s.creator_id
                ORDER BY sighting_count DESC, last_seen DESC
                LIMIT @limit
            )
            SELECT g.creator_id,
                {ResolvedName("g.creator_id")},
                g.sighting_count,
                g.unique_world_count,
                g.friend_sighting_count,
                g.last_seen,
                COALESCE(NULLIF(last_s.world_name, ''), (SELECT w.name FROM cache_world w WHERE w.id = last_s.world_id), ''),
                COALESCE(NULLIF(last_s.world_id, ''), CASE WHEN instr(COALESCE(last_s.location, ''), ':') > 0 THEN substr(last_s.location, 1, instr(last_s.location, ':') - 1) ELSE '' END)
            FROM grouped g
            LEFT JOIN {sightings} last_s ON last_s.id = (
                SELECT h.id
                FROM {sightings} h
                WHERE h.creator_id = g.creator_id
                ORDER BY h.created_at DESC, h.id DESC
                LIMIT 1
            )
            ORDER BY g.sighting_count DESC, g.last_seen DESC
            """,
            ("@limit", limit));
    }

    public string GetSpottedPeople(string selfId, long limit)
    {
        string sightings = UserTable("instance_sightings");
        string people = UserTable("instance_sighting_people");
        string friendLog = UserTable("friend_log_current");
        string worldIdExpr = "CASE WHEN s.world_id != '' THEN s.world_id WHEN instr(s.location, ':') > 0 THEN substr(s.location, 1, instr(s.location, ':') - 1) ELSE s.location END";
        return Rows($"""
            WITH resolved AS (
                SELECT p.sighting_id,
                    COALESCE(NULLIF(p.user_id, ''), o.user_id) AS user_id,
                    COALESCE(NULLIF(p.display_name, ''), NULLIF(o.display_name, ''), '') AS display_name,
                    p.is_friend
                FROM {people} p
                LEFT JOIN picture_owners o ON p.user_id = '' AND p.file_id != '' AND o.file_id = p.file_id
                WHERE p.user_id != '' OR (p.file_id != '' AND o.user_id IS NOT NULL AND o.user_id != '')
            ), grouped AS (
                SELECT r.user_id,
                    MAX(NULLIF(r.display_name, '')) AS best_name,
                    COUNT(DISTINCT s.id) AS sighting_count,
                    COUNT(DISTINCT NULLIF({worldIdExpr}, '')) AS unique_world_count,
                    COUNT(DISTINCT NULLIF(s.creator_id, '')) AS unique_host_count,
                    MAX(s.created_at) AS last_seen,
                    MAX(r.is_friend) AS max_is_friend
                FROM resolved r
                JOIN {sightings} s ON s.id = r.sighting_id
                WHERE r.user_id != '' AND r.user_id != @selfId
                GROUP BY r.user_id
                ORDER BY sighting_count DESC, last_seen DESC
                LIMIT @limit
            )
            SELECT g.user_id,
                COALESCE(
                    NULLIF((SELECT f.display_name FROM {friendLog} f WHERE f.user_id = g.user_id AND f.display_name != ''), ''),
                    NULLIF(g.best_name, ''),
                    {ResolvedName("g.user_id")}
                ),
                g.sighting_count,
                g.unique_world_count,
                g.unique_host_count,
                g.last_seen,
                COALESCE(NULLIF(last_s.world_name, ''), (SELECT w.name FROM cache_world w WHERE w.id = last_s.world_id), ''),
                COALESCE(NULLIF(last_s.world_id, ''), CASE WHEN instr(COALESCE(last_s.location, ''), ':') > 0 THEN substr(last_s.location, 1, instr(last_s.location, ':') - 1) ELSE '' END),
                CASE WHEN g.max_is_friend = 1 OR EXISTS (SELECT 1 FROM {friendLog} f WHERE f.user_id = g.user_id) THEN 1 ELSE 0 END
            FROM grouped g
            LEFT JOIN {sightings} last_s ON last_s.id = (
                SELECT s2.id
                FROM {sightings} s2
                WHERE s2.id IN (
                    SELECT p2.sighting_id FROM {people} p2 WHERE p2.user_id = g.user_id
                    UNION
                    SELECT p2.sighting_id FROM picture_owners o2
                    JOIN {people} p2 ON p2.file_id = o2.file_id
                    WHERE o2.user_id = g.user_id AND p2.user_id = ''
                )
                ORDER BY s2.created_at DESC, s2.id DESC
                LIMIT 1
            )
            ORDER BY g.sighting_count DESC, g.last_seen DESC
            """,
            ("@selfId", selfId),
            ("@limit", limit));
    }
}
