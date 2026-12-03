namespace VRCX.Database;

#if LINUX
public
#else
internal
#endif
sealed partial class DatabaseApi
{
    public string LookupGameLog(string[] filters, string[] vipIds, long maxEntries) =>
        LookupGameLogCore(filters, vipIds, string.Empty, string.Empty, string.Empty, maxEntries);

    public string LookupGameLogFiltered(string[] filters, string[] vipIds, string creator, string participant, string userId, long maxEntries) =>
        LookupGameLogCore(filters, vipIds, creator, participant, userId, maxEntries);

    private string LookupGameLogCore(string[] filters, string[] vipIds, string creator, string participant, string userId, long maxEntries)
    {
        var args = new List<(string Name, object? Value)> { ("@perTable", maxEntries) };
        string vipClause = VipClause(vipIds, args);
        string typeClause = JoinLeaveTypeClause(IsFilterSelected(filters, "OnPlayerJoined"), IsFilterSelected(filters, "OnPlayerLeft"));
        string resourceClause = ResourceTypeClause(IsFilterSelected(filters, "StringLoad"), IsFilterSelected(filters, "ImageLoad"));
        (string trimmedCreator, string trimmedParticipant) = AddEntityFilterParameters(creator, participant, userId, args);
        bool hasEntityFilter = trimmedCreator.Length > 0 || trimmedParticipant.Length > 0;
        var selects = new List<string>();
        if (IsFilterSelected(filters, "Location"))
        {
            selects.Add(GameLogSelect(GameLogLocationProjection, "gamelog_location", BuildWhere(string.Empty, LocationEntityFilterClause("outer_gl.location", "outer_gl.group_name", trimmedCreator, trimmedParticipant, userId))));
        }

        if (IsFilterSelected(filters, "OnPlayerJoined") || IsFilterSelected(filters, "OnPlayerLeft"))
        {
            selects.Add(GameLogSelect(GameLogJoinLeaveProjection, "gamelog_join_leave", BuildWhere($"{vipClause} {typeClause}", RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (IsFilterSelected(filters, "PortalSpawn"))
        {
            selects.Add(GameLogSelect(GameLogPortalSpawnProjection, "gamelog_portal_spawn", BuildWhere(vipClause, RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (!hasEntityFilter && IsFilterSelected(filters, "Event"))
        {
            selects.Add(GameLogSelect(GameLogEventProjection, "gamelog_event", string.Empty));
        }

        if (IsFilterSelected(filters, "External"))
        {
            selects.Add(GameLogSelect(GameLogExternalProjection, "gamelog_external", BuildWhere(vipClause, RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (IsFilterSelected(filters, "VideoPlay"))
        {
            selects.Add(GameLogSelect(GameLogVideoPlayProjection, "gamelog_video_play", BuildWhere(vipClause, RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (IsFilterSelected(filters, "StringLoad") || IsFilterSelected(filters, "ImageLoad"))
        {
            selects.Add(GameLogSelect(GameLogResourceLoadProjection, "gamelog_resource_load", BuildWhere(resourceClause, LocationEntityFilterClause("outer_gl.location", groupNameExpr: null, trimmedCreator, trimmedParticipant, userId))));
        }

        return QueryUnion(selects, args, maxEntries);
    }

    public string SearchGameLog(string search, string[] filters, string[] vipIds, string userId, long maxEntries) =>
        SearchGameLogCore(search, filters, vipIds, string.Empty, string.Empty, userId, maxEntries);

    public string SearchGameLogFiltered(string search, string[] filters, string[] vipIds, string creator, string participant, string userId, long maxEntries) =>
        SearchGameLogCore(search, filters, vipIds, creator, participant, userId, maxEntries);

    private string SearchGameLogCore(string search, string[] filters, string[] vipIds, string creator, string participant, string userId, long maxEntries)
    {
        var args = new List<(string Name, object? Value)>
        {
            ("@searchLike", $"%{search}%"),
            ("@perTable", maxEntries),
            ("@userId", userId),
        };
        string vipClause = VipClause(vipIds, args);
        string typeClause = JoinLeaveTypeClause(IsFilterSelected(filters, "OnPlayerJoined"), IsFilterSelected(filters, "OnPlayerLeft"));
        string resourceClause = ResourceTypeClause(IsFilterSelected(filters, "StringLoad"), IsFilterSelected(filters, "ImageLoad"));
        (string trimmedCreator, string trimmedParticipant) = AddEntityFilterParameters(creator, participant, userId, args);
        bool hasEntityFilter = trimmedCreator.Length > 0 || trimmedParticipant.Length > 0;
        var selects = new List<string>();
        if (IsFilterSelected(filters, "Location"))
        {
            selects.Add(GameLogSelect(GameLogLocationProjection, "gamelog_location", BuildSearchWhere("(world_name LIKE @searchLike OR group_name LIKE @searchLike)", LocationEntityFilterClause("outer_gl.location", "outer_gl.group_name", trimmedCreator, trimmedParticipant, userId))));
        }

        if (IsFilterSelected(filters, "OnPlayerJoined") || IsFilterSelected(filters, "OnPlayerLeft"))
        {
            selects.Add(GameLogSelect(GameLogJoinLeaveProjection, "gamelog_join_leave", BuildSearchWhere($"(display_name LIKE @searchLike AND user_id != @userId) {vipClause} {typeClause}", RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (IsFilterSelected(filters, "PortalSpawn"))
        {
            selects.Add(GameLogSelect(GameLogPortalSpawnProjection, "gamelog_portal_spawn", BuildSearchWhere($"(display_name LIKE @searchLike OR world_name LIKE @searchLike) {vipClause}", RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (!hasEntityFilter && IsFilterSelected(filters, "Event"))
        {
            selects.Add(GameLogSelect(GameLogEventProjection, "gamelog_event", "WHERE data LIKE @searchLike"));
        }

        if (IsFilterSelected(filters, "External"))
        {
            selects.Add(GameLogSelect(GameLogExternalProjection, "gamelog_external", BuildSearchWhere($"(display_name LIKE @searchLike OR message LIKE @searchLike) {vipClause}", RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (IsFilterSelected(filters, "VideoPlay"))
        {
            selects.Add(GameLogSelect(GameLogVideoPlayProjection, "gamelog_video_play", BuildSearchWhere($"(video_url LIKE @searchLike OR video_name LIKE @searchLike OR display_name LIKE @searchLike) {vipClause}", RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (IsFilterSelected(filters, "StringLoad") || IsFilterSelected(filters, "ImageLoad"))
        {
            selects.Add(GameLogSelect(GameLogResourceLoadProjection, "gamelog_resource_load", BuildSearchWhere($"resource_url LIKE @searchLike {resourceClause}", LocationEntityFilterClause("outer_gl.location", groupNameExpr: null, trimmedCreator, trimmedParticipant, userId))));
        }

        return QueryUnion(selects, args, maxEntries);
    }
}
