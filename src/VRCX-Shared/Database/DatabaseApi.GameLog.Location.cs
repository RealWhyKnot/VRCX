namespace VRCX.Database;

#if LINUX
public
#else
internal
#endif
sealed partial class DatabaseApi
{
    public string GetGameLogByLocation(string instanceId, string[] filters, string[] vipIds, string userId, long searchTableSize) =>
        GetGameLogByLocationCore(instanceId, filters, vipIds, string.Empty, string.Empty, userId, searchTableSize);

    public string GetGameLogByLocationFiltered(string instanceId, string[] filters, string[] vipIds, string creator, string participant, string userId, long searchTableSize) =>
        GetGameLogByLocationCore(instanceId, filters, vipIds, creator, participant, userId, searchTableSize);

    private string GetGameLogByLocationCore(string instanceId, string[] filters, string[] vipIds, string creator, string participant, string userId, long searchTableSize)
    {
        var args = new List<(string Name, object? Value)>
        {
            ("@locationLike", $"%{instanceId}%"),
            ("@perTable", searchTableSize),
            ("@userId", userId),
        };
        string vipClause = VipClause(vipIds, args);
        string typeClause = JoinLeaveTypeClause(IsFilterSelected(filters, "OnPlayerJoined"), IsFilterSelected(filters, "OnPlayerLeft"));
        string resourceClause = ResourceTypeClause(IsFilterSelected(filters, "StringLoad"), IsFilterSelected(filters, "ImageLoad"));
        (string trimmedCreator, string trimmedParticipant) = AddEntityFilterParameters(creator, participant, userId, args);
        var selects = new List<string>();
        if (IsFilterSelected(filters, "Location"))
        {
            selects.Add(GameLogSelect(GameLogLocationProjection, "gamelog_location", BuildSearchWhere("location LIKE @locationLike", LocationEntityFilterClause("outer_gl.location", "outer_gl.group_name", trimmedCreator, trimmedParticipant, userId))));
        }

        if (IsFilterSelected(filters, "OnPlayerJoined") || IsFilterSelected(filters, "OnPlayerLeft"))
        {
            selects.Add(GameLogSelect(GameLogJoinLeaveProjection, "gamelog_join_leave", BuildSearchWhere($"(location LIKE @locationLike AND user_id != @userId) {vipClause} {typeClause}", RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (IsFilterSelected(filters, "PortalSpawn"))
        {
            selects.Add(GameLogSelect(GameLogPortalSpawnProjection, "gamelog_portal_spawn", BuildSearchWhere($"location LIKE @locationLike {vipClause}", RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (IsFilterSelected(filters, "VideoPlay"))
        {
            selects.Add(GameLogSelect(GameLogVideoPlayProjection, "gamelog_video_play", BuildSearchWhere($"location LIKE @locationLike {vipClause}", RowEntityFilterClause("outer_gl.location", "outer_gl.", trimmedCreator, trimmedParticipant))));
        }

        if (IsFilterSelected(filters, "StringLoad") || IsFilterSelected(filters, "ImageLoad"))
        {
            selects.Add(GameLogSelect(GameLogResourceLoadProjection, "gamelog_resource_load", BuildSearchWhere($"location LIKE @locationLike {resourceClause}", LocationEntityFilterClause("outer_gl.location", groupNameExpr: null, trimmedCreator, trimmedParticipant, userId))));
        }

        return QueryUnion(selects, args, searchTableSize);
    }
}
