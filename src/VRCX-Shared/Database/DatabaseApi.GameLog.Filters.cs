namespace VRCX.Database;

#if LINUX
public
#else
internal
#endif
sealed partial class DatabaseApi
{
    private string GameLogCreatorCondition(string locationExpr, string? groupNameExpr, string creator)
    {
        locationExpr = RequireQualifiedColumn(locationExpr, nameof(locationExpr));
        if (groupNameExpr is not null)
        {
            groupNameExpr = RequireQualifiedColumn(groupNameExpr, nameof(groupNameExpr));
        }

        if (IsEntityId(creator))
        {
            string sightingMatch = _userPrefix.Length > 0
                ? $" OR EXISTS (SELECT 1 FROM {UserTable("instance_sightings")} s WHERE s.location = {locationExpr} AND s.creator_id = @creator)"
                : string.Empty;
            return $"(instr(COALESCE({locationExpr}, ''), '(' || @creator || ')') > 0{sightingMatch})";
        }

        string groupClause = groupNameExpr is not null
            ? $"vrcx_contains(coalesce({groupNameExpr}, ''), @creator)"
            : $"EXISTS (SELECT 1 FROM gamelog_location gl WHERE gl.location = {locationExpr} AND vrcx_contains(coalesce(gl.group_name, ''), @creator))";

        string locationCreator = CreatorFromLocation($"COALESCE({locationExpr}, '')");
        string friendSubquery = _userPrefix.Length > 0
            ? $" OR {locationCreator} IN (SELECT f.user_id FROM {UserTable("friend_log_current")} f WHERE f.user_id != '' AND vrcx_contains(coalesce(f.display_name, ''), @creator))"
            : string.Empty;

        string locationCreatorClause = $"""
            ({locationCreator} != '' AND (
                {locationCreator} IN (SELECT o.user_id FROM picture_owners o WHERE o.user_id != '' AND vrcx_contains(o.display_name, @creator))
                OR {locationCreator} IN (SELECT jl.user_id FROM gamelog_join_leave jl WHERE jl.user_id != '' AND vrcx_contains(coalesce(jl.display_name, ''), @creator)){friendSubquery}
            ))
            """;

        if (_userPrefix.Length == 0)
        {
            return $"({groupClause} OR {locationCreatorClause})";
        }

        string friendSightingCreator = $" OR s.creator_id IN (SELECT f.user_id FROM {UserTable("friend_log_current")} f WHERE vrcx_contains(coalesce(f.display_name, ''), @creator))";
        string sightingNameClause = $"""
            EXISTS (SELECT 1 FROM {UserTable("instance_sightings")} s
                WHERE s.location = {locationExpr}
                  AND (vrcx_contains(s.creator_name, @creator)
                       OR s.creator_id IN (SELECT o.user_id FROM picture_owners o WHERE o.user_id != '' AND vrcx_contains(o.display_name, @creator)){friendSightingCreator}))
            """;
        return $"({groupClause} OR {sightingNameClause} OR {locationCreatorClause})";
    }

    private static string GameLogParticipantRowCondition(string alias, string participant) =>
        IsEntityId(participant)
            ? $"{alias}user_id = @participant"
            : $"({alias}user_id = @participant OR vrcx_contains(coalesce({alias}display_name, ''), @participant))";

    private static (string Creator, string Participant) AddEntityFilterParameters(
        string creator,
        string participant,
        string userId,
        List<(string Name, object? Value)> args)
    {
        string trimmedCreator = creator.Trim();
        string trimmedParticipant = participant.Trim();
        if (trimmedCreator.Length > 0)
        {
            args.Add(("@creator", trimmedCreator));
        }

        if (trimmedParticipant.Length > 0)
        {
            args.Add(("@participant", trimmedParticipant));
            if (userId.Length > 0 && !args.Exists(arg => string.Equals(arg.Name, "@userId", StringComparison.Ordinal)))
            {
                args.Add(("@userId", userId));
            }
        }

        return (trimmedCreator, trimmedParticipant);
    }

    private string LocationEntityFilterClause(string locationExpr, string? groupNameExpr, string creator, string participant, string userId) =>
        EntityFilterClause(
            locationExpr,
            groupNameExpr,
            participant.Length > 0 ? GameLogLocationParticipantCondition(locationExpr, participant, userId) : string.Empty,
            creator);

    private string RowEntityFilterClause(string locationExpr, string rowAliasPrefix, string creator, string participant) =>
        EntityFilterClause(
            locationExpr,
            groupNameExpr: null,
            participant.Length > 0 ? GameLogParticipantRowCondition(rowAliasPrefix, participant) : string.Empty,
            creator);

    private string EntityFilterClause(string locationExpr, string? groupNameExpr, string participantClause, string creator)
    {
        var clauses = new List<string>();
        if (creator.Length > 0)
        {
            clauses.Add(GameLogCreatorCondition(locationExpr, groupNameExpr, creator));
        }

        if (participantClause.Length > 0)
        {
            clauses.Add(participantClause);
        }

        return clauses.Count == 0 ? string.Empty : string.Join(" AND ", clauses);
    }

    private static string BuildWhere(string baseClauses, string entityClause)
    {
        string combined = $"{baseClauses} {(entityClause.Length > 0 ? $"AND {entityClause}" : string.Empty)}".Trim();
        return combined.Length == 0 ? string.Empty : $"WHERE 1=1 {combined}";
    }

    private static string BuildSearchWhere(string baseCondition, string entityClause) =>
        entityClause.Length == 0
            ? $"WHERE {baseCondition}"
            : $"WHERE {baseCondition} AND {entityClause}";

    private static string RequireQualifiedColumn(string expr, string paramName) =>
        expr.Contains('.', StringComparison.Ordinal)
            ? expr
            : throw new ArgumentException("Column expression must be table-qualified.", paramName);

    private static string GameLogLocationParticipantCondition(string locationExpr, string participant, string userId)
    {
        locationExpr = RequireQualifiedColumn(locationExpr, nameof(locationExpr));
        string selfClause = userId.Length > 0 ? " AND jl.user_id != @userId" : string.Empty;
        return $"""
            EXISTS (SELECT 1 FROM gamelog_join_leave jl
                WHERE jl.location = {locationExpr}{selfClause}
                  AND {GameLogParticipantRowCondition("jl.", participant)})
            """;
    }

    private static string GameLogSessionParticipantCondition(string locationAlias, string participant, string selfId)
    {
        string selfClause = selfId.Length > 0 ? " AND g.user_id != @selfId" : string.Empty;
        return $"""
            EXISTS (
                SELECT 1
                FROM gamelog_join_leave g
                WHERE g.location = {locationAlias}.location{selfClause}
                  AND {GameLogParticipantRowCondition("g.", participant)}
                  AND julianday(g.created_at) >= julianday({locationAlias}.created_at) - (2.0 / 86400.0)
                  AND (
                      CASE
                          WHEN COALESCE({locationAlias}.time, 0) > 0 THEN julianday(g.created_at) <= julianday({locationAlias}.created_at) + ({locationAlias}.time / 86400000.0) + (5.0 / 86400.0)
                          WHEN (SELECT l2.created_at FROM gamelog_location l2 WHERE l2.id > {locationAlias}.id ORDER BY l2.id LIMIT 1) IS NOT NULL
                              THEN julianday(g.created_at) <= julianday((SELECT l2.created_at FROM gamelog_location l2 WHERE l2.id > {locationAlias}.id ORDER BY l2.id LIMIT 1)) + (5.0 / 86400.0)
                          ELSE 1
                      END
                  )
            )
            """;
    }
}
