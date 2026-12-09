namespace VRCX.Database;

#if LINUX
public
#else
internal
#endif
sealed partial class DatabaseApi
{
    private static readonly string[] SightingSources = ["discover", "active", "applied"];

    private string SightingSelfKey => _userPrefix.TrimStart('_');

    public string SearchInstanceSightings(string query, string creator, string participant, string source, string dateFrom, string dateTo, long limit, long offset)
    {
        string people = UserTable("instance_sighting_people");
        var search = new SightingSearch(query.Trim(), creator.Trim(), participant.Trim(), source, dateFrom, dateTo);
        var args = new List<(string Name, object? Value)> { ("@limit", limit), ("@offset", offset), ("@self", SightingSelfKey) };
        string where = SightingSearchWhere(search, args);
        bool isRanked = search.Query.Length > 0;
        string rank = isRanked ? SightingRank(people) : "0";
        string order = isRanked ? "match_rank, s.created_at DESC, s.id DESC" : "s.created_at DESC, s.id DESC";
        return Rows($"""
            WITH hits AS (
                SELECT s.id, s.created_at, s.location, s.world_id, s.world_name, s.creator_id, s.creator_name, s.user_count, s.capacity, s.source, {rank} AS match_rank,
                    {JoinWindowStart("s.created_at")} AS join_from, {JoinWindowEnd("s.created_at")} AS join_to
                FROM {UserTable("instance_sightings")} s
                {where}
                ORDER BY {order}
                LIMIT @limit OFFSET @offset
            ),
            crowd_raw AS MATERIALIZED (
                SELECT p.sighting_id, {SightingPersonId} AS user_id, p.file_id, {SightingPersonName} AS name, p.is_friend
                FROM hits s
                CROSS JOIN {people} p ON p.sighting_id = s.id
                {SightingPersonOwner}
                UNION ALL
                SELECT s.id, g.user_id, '', COALESCE(g.display_name, ''), 0
                FROM hits s
                CROSS JOIN gamelog_join_leave g ON {SightingJoinMatch("s", "g", "s.join_from", "s.join_to")}
            ),
            crowd AS (
                SELECT sighting_id, MAX(user_id) AS user_id, MAX(name) AS name, MAX(is_friend) AS is_friend
                FROM crowd_raw
                GROUP BY sighting_id, CASE WHEN user_id != '' THEN user_id ELSE 'file:' || file_id END
            ),
            people_list AS MATERIALIZED (
                SELECT sighting_id, group_concat(entry, char(31)) AS people, COUNT(*) AS people_count
                FROM (
                    SELECT c.sighting_id, CASE WHEN c.person IS NOT NULL THEN c.is_friend || char(30) || c.user_id || char(30) || c.person END AS entry
                    FROM (
                        SELECT k.sighting_id, k.user_id,
                            COALESCE(NULLIF(k.name, ''), NULLIF({ResolvedName("k.user_id")}, '')) AS person,
                            {SightingFriendFlag("k.is_friend", "k.user_id")} AS is_friend
                        FROM crowd k
                    ) c
                    ORDER BY c.sighting_id, c.is_friend DESC, c.person COLLATE NOCASE
                )
                GROUP BY sighting_id
            )
            SELECT s.id, s.created_at, s.location,
                COALESCE(NULLIF(s.world_name, ''), (SELECT w.name FROM cache_world w WHERE w.id = s.world_id), ''),
                s.creator_id,
                COALESCE(NULLIF(s.creator_name, ''), {ResolvedName("s.creator_id")}),
                s.user_count, s.capacity,
                l.people,
                COALESCE(l.people_count, 0),
                s.source
            FROM hits s
            LEFT JOIN people_list l ON l.sighting_id = s.id
            ORDER BY s.match_rank, s.created_at DESC, s.id DESC
            """, [.. args]);
    }

    private static string JoinWindowStart(string createdAt) => $"strftime('%Y-%m-%dT%H:%M:%fZ', {createdAt}, '-12 hours')";

    private static string JoinWindowEnd(string createdAt) => $"strftime('%Y-%m-%dT%H:%M:%fZ', {createdAt}, '+10 minutes')";

    private static string SightingJoinMatch(string sighting, string join) =>
        SightingJoinMatch(sighting, join, JoinWindowStart($"{sighting}.created_at"), JoinWindowEnd($"{sighting}.created_at"));

    private static string SightingJoinMatch(string sighting, string join, string from, string to) => $"""
        {sighting}.source = 'applied' AND {join}.location = {sighting}.location AND {join}.type = 'OnPlayerJoined'
            AND {join}.created_at BETWEEN {from} AND {to}
            AND {join}.user_id != '' AND replace(replace({join}.user_id, '-', ''), '_', '') != @self
            AND NOT EXISTS (
                SELECT 1 FROM gamelog_join_leave l
                WHERE l.location = {join}.location AND l.type = 'OnPlayerLeft' AND l.user_id = {join}.user_id
                    AND l.created_at >= {join}.created_at AND l.created_at <= {sighting}.created_at
            )
            AND NOT EXISTS (
                SELECT 1 FROM gamelog_location loc
                WHERE loc.created_at > {sighting}.created_at AND loc.created_at < {join}.created_at
                    AND loc.location != {sighting}.location
            )
        """;

    private static string JoinedPlayerMatch(string needle, bool isId)
    {
        string player = isId
            ? $"g.user_id = {needle}"
            : $"(g.user_id = {needle} OR g.display_name IN (SELECT n.display_name FROM (SELECT DISTINCT display_name FROM gamelog_join_leave) n WHERE vrcx_contains(n.display_name, {needle})))";
        string exact = isId ? $"g.user_id = {needle}" : $"(g.user_id = {needle} OR vrcx_contains(COALESCE(g.display_name, ''), {needle}))";
        return $"""
            (s.source = 'applied'
                AND s.location IN (SELECT g.location FROM gamelog_join_leave g WHERE g.type = 'OnPlayerJoined' AND {player})
                AND EXISTS (SELECT 1 FROM gamelog_join_leave g WHERE {SightingJoinMatch("s", "g")} AND {exact}))
            """;
    }

    private static string StartsWithQuery(string column) => $"vrcx_contains(substr(COALESCE({column}, ''), 1, length(@query)), @query)";

    private static string SightingRank(string people) => $"""
        CASE
            WHEN s.creator_id = @query
                OR EXISTS (SELECT 1 FROM {people} p {SightingPersonOwner} WHERE p.sighting_id = s.id AND ({SightingPersonId} = @query OR {StartsWithQuery(SightingPersonName)}))
                OR EXISTS (SELECT 1 FROM gamelog_join_leave g WHERE {SightingJoinMatch("s", "g")} AND (g.user_id = @query OR {StartsWithQuery("g.display_name")}))
                THEN 0
            WHEN {StartsWithQuery("s.world_name")} OR {StartsWithQuery("s.creator_name")}
                OR EXISTS (SELECT 1 FROM {people} p {SightingPersonOwner} WHERE p.sighting_id = s.id AND vrcx_contains({SightingPersonName}, @query))
                OR EXISTS (SELECT 1 FROM gamelog_join_leave g WHERE {SightingJoinMatch("s", "g")} AND vrcx_contains(COALESCE(g.display_name, ''), @query))
                THEN 1
            ELSE 2
        END
        """;

    private string SightingSearchWhere(SightingSearch search, List<(string Name, object? Value)> args)
    {
        string people = UserTable("instance_sighting_people");
        var clauses = new List<string>();
        void Add(string name, string value, string sql)
        {
            args.Add((name, value));
            clauses.Add(sql);
        }

        if (search.Query.Length > 0)
        {
            Add("@query", search.Query, $"""
                (vrcx_contains(s.world_name, @query) OR vrcx_contains(s.location, @query) OR vrcx_contains(s.creator_name, @query) OR s.creator_id = @query
                    OR s.world_id IN (SELECT w.id FROM cache_world w WHERE vrcx_contains(coalesce(w.name, ''), @query))
                    OR s.id IN (SELECT p.sighting_id FROM {people} p WHERE p.user_id = @query OR vrcx_contains(p.display_name, @query))
                    OR s.id IN (SELECT p.sighting_id FROM picture_owners o JOIN {people} p ON p.file_id = o.file_id WHERE o.user_id = @query OR vrcx_contains(o.display_name, @query))
                    OR {JoinedPlayerMatch("@query", isId: false)})
                """);
        }

        if (search.Creator.Length > 0)
        {
            Add("@creator", search.Creator, IsEntityId(search.Creator)
                ? "s.creator_id = @creator"
                : $"(vrcx_contains(s.creator_name, @creator) OR s.creator_id IN (SELECT o.user_id FROM picture_owners o WHERE o.user_id != '' AND vrcx_contains(o.display_name, @creator)) OR s.creator_id IN (SELECT f.user_id FROM {UserTable("friend_log_current")} f WHERE vrcx_contains(coalesce(f.display_name, ''), @creator)))");
        }

        if (search.Participant.Length > 0)
        {
            Add("@participant", search.Participant, IsEntityId(search.Participant)
                ? $"(s.id IN (SELECT p.sighting_id FROM {people} p WHERE p.user_id = @participant UNION SELECT p.sighting_id FROM picture_owners o JOIN {people} p ON p.file_id = o.file_id WHERE o.user_id = @participant AND p.user_id = '') OR {JoinedPlayerMatch("@participant", isId: true)})"
                : $"(s.id IN (SELECT p.sighting_id FROM {people} p WHERE vrcx_contains(p.display_name, @participant) UNION SELECT p.sighting_id FROM picture_owners o JOIN {people} p ON p.file_id = o.file_id WHERE p.user_id = '' AND vrcx_contains(o.display_name, @participant)) OR {JoinedPlayerMatch("@participant", isId: false)})");
        }

        if (SightingSources.Contains(search.Source, StringComparer.Ordinal))
        {
            Add("@source", search.Source, "s.source = @source");
        }

        if (search.DateFrom.Length > 0)
        {
            Add("@dateFrom", search.DateFrom, "s.created_at >= @dateFrom");
        }

        if (search.DateTo.Length > 0)
        {
            Add("@dateTo", search.DateTo, "s.created_at <= @dateTo");
        }

        return clauses.Count == 0 ? string.Empty : "WHERE " + string.Join("\n    AND ", clauses);
    }

    private static bool IsEntityId(string value) => value.StartsWith("usr_", StringComparison.Ordinal) || value.StartsWith("grp_", StringComparison.Ordinal);

    private string ResolvedName(string column) => $"""
        CASE WHEN {column} = '' THEN '' ELSE COALESCE(
            (SELECT f.display_name FROM {UserTable("friend_log_current")} f WHERE f.user_id = {column} AND f.display_name != ''),
            (SELECT h.creator_name FROM {UserTable("instance_sightings")} h WHERE h.creator_id = {column} AND h.creator_name != '' ORDER BY h.id DESC LIMIT 1),
            (SELECT o.display_name FROM picture_owners o WHERE o.user_id = {column} AND o.display_name != '' LIMIT 1),
            (SELECT g.display_name FROM gamelog_join_leave g WHERE g.user_id = {column} ORDER BY g.created_at DESC LIMIT 1),
            '') END
        """;

    private readonly record struct SightingSearch(string Query, string Creator, string Participant, string Source, string DateFrom, string DateTo);
}
