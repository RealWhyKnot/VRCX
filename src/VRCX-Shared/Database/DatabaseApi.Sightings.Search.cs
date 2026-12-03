namespace VRCX.Database;

#if LINUX
public
#else
internal
#endif
sealed partial class DatabaseApi
{
    private static readonly string[] SightingSources = ["discover", "active", "applied"];

    public string SearchInstanceSightings(string query, string creator, string participant, string source, string dateFrom, string dateTo, long limit, long offset)
    {
        string people = UserTable("instance_sighting_people");
        var args = new List<(string Name, object? Value)> { ("@limit", limit), ("@offset", offset) };
        string where = SightingSearchWhere(new SightingSearch(query.Trim(), creator.Trim(), participant.Trim(), source, dateFrom, dateTo), args);
        return Rows($"""
            SELECT s.id, s.created_at, s.location,
                COALESCE(NULLIF(s.world_name, ''), (SELECT w.name FROM cache_world w WHERE w.id = s.world_id), ''),
                s.creator_id,
                COALESCE(NULLIF(s.creator_name, ''), {ResolvedName("s.creator_id")}),
                s.user_count, s.capacity,
                (SELECT group_concat(is_friend || char(30) || user_id || char(30) || person, char(31)) FROM (
                    SELECT q.user_id,
                        COALESCE(NULLIF(q.name, ''), NULLIF({ResolvedName("q.user_id")}, '')) AS person,
                        {SightingFriendFlag("q.is_friend", "q.user_id")} AS is_friend
                    FROM (
                        SELECT {SightingPersonId} AS user_id, {SightingPersonName} AS name, p.is_friend
                        FROM {people} p
                        {SightingPersonOwner}
                        WHERE p.sighting_id = s.id) q
                    ORDER BY is_friend DESC, person COLLATE NOCASE
                ) WHERE person IS NOT NULL),
                (SELECT COUNT(*) FROM {people} p WHERE p.sighting_id = s.id),
                s.source
            FROM {UserTable("instance_sightings")} s
            {where}
            ORDER BY s.created_at DESC, s.id DESC
            LIMIT @limit OFFSET @offset
            """, [.. args]);
    }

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
                    OR s.id IN (SELECT p.sighting_id FROM picture_owners o JOIN {people} p ON p.file_id = o.file_id WHERE o.user_id = @query OR vrcx_contains(o.display_name, @query)))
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
                ? $"s.id IN (SELECT p.sighting_id FROM {people} p WHERE p.user_id = @participant UNION SELECT p.sighting_id FROM picture_owners o JOIN {people} p ON p.file_id = o.file_id WHERE o.user_id = @participant AND p.user_id = '')"
                : $"s.id IN (SELECT p.sighting_id FROM {people} p WHERE vrcx_contains(p.display_name, @participant) UNION SELECT p.sighting_id FROM picture_owners o JOIN {people} p ON p.file_id = o.file_id WHERE p.user_id = '' AND vrcx_contains(o.display_name, @participant))");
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
