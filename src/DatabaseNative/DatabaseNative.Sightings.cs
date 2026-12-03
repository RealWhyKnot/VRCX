using System.Text.Json;
using VRCX.Database;

namespace VRCX;

internal static partial class DatabaseNative
{
    private static void CheckSightingSearch(SQLiteDatabase db, DatabaseApi api)
    {
        Ensure(Number(db, "SELECT COUNT(*) FROM pragma_table_info('usrreview001_instance_sightings') WHERE name = 'source'") == 1, "Sightings are missing the source column");
        Ensure(Number(db, "SELECT COUNT(*) FROM sqlite_schema WHERE name IN ('usrreview001_instance_sightings_created_idx', 'usrreview001_instance_sightings_world_created_idx', 'usrreview001_feed_gps_location_idx', 'gamelog_location_location_idx')") == 4,
            "The sighting search indexes were not created");
        SeedSightings(api);
        try
        {
            Ensure(Number(db, "SELECT COUNT(*) FROM usrreview001_instance_sightings WHERE source = ''") == 1, "An unknown sighting source was stored");
            CheckSightingFilters(api);
            CheckWhereSeen(api);
            CheckSightingPatterns(api);
            CheckGameLogEntityFilters(api);
        }
        finally
        {
            _ = db.ExecuteNonQuery("""
                DELETE FROM usrreview001_instance_sighting_people;
                DELETE FROM usrreview001_instance_sightings;
                DELETE FROM picture_owners;
                DELETE FROM gamelog_location;
                DELETE FROM gamelog_join_leave;
                """);
        }
    }

    private static void SeedSightings(DatabaseApi api)
    {
        api.AddInstanceSighting("2026-11-20T10:00:00.000Z", "wrld_a:1~private(usr_host)", "wrld_a", "Black Cat", "usr_host", "Hosty", 5, 20, "discover",
            ["usr_target", "usr_friend", ""], ["file_t", "file_f", "file_x"], ["Target", "Friendly", ""], ["0", "1", "0"]);
        api.AddInstanceSighting("2026-11-21T10:00:00.000Z", "wrld_b:2~group(grp_club)", "wrld_b", "Miami Beach", "grp_club", "Club", 3, 10, "applied",
            ["usr_other"], ["file_o"], ["Otto"], ["0"]);
        api.AddInstanceSighting("2026-11-22T10:00:00.000Z", "wrld_b:3", "wrld_b", "Miami Beach", "", "", 1, 10, "made up", [], [], [], []);
        api.SavePictureOwner("file_x", "user", "usr_pictured", "Pic Person", "2026-11-20T10:00:00.000Z");
        _ = api.AddGamelogLocation("2026-11-23T09:00:00.000Z", "wrld_c:3~friends(usr_cfriend)", "wrld_c", "Chill Room", 3_600_000, string.Empty);
        _ = api.AddGamelogLocation("2026-11-24T09:00:00.000Z", "wrld_d:4~group(grp_club)", "wrld_d", "Club Stage", 1_800_000, "Night Club");
        _ = api.AddGamelogJoinLeave("2026-11-23T10:00:00.000Z", "OnPlayerLeft", "Target", "wrld_c:3~friends(usr_cfriend)", "usr_target", 3_600_000);
        _ = api.AddGamelogJoinLeave("2026-11-23T09:30:00.000Z", "OnPlayerLeft", "Buddy", "wrld_c:3~friends(usr_cfriend)", "usr_buddy", 600_000);
        _ = api.AddGamelogJoinLeave("2026-11-24T09:15:00.000Z", "OnPlayerJoined", "Otto", "wrld_d:4~group(grp_club)", "usr_other", 0);
    }

    private static void CheckSightingFilters(DatabaseApi api)
    {
        EnsureIds(api, "3,2,1", "Unfiltered search returned the wrong sightings");
        EnsureIds(api, "1", "Creator id search failed", creator: "usr_host");
        EnsureIds(api, "2", "Creator name search failed", creator: "club");
        EnsureIds(api, "1", "Participant id search failed", participant: "usr_target");
        EnsureIds(api, "1", "Participant picture-owner search failed", participant: "pic person");
        EnsureIds(api, "1", "Participant picture-owner id search failed", participant: "usr_pictured");
        EnsureIds(api, "2", "Source search failed", source: "applied");
        EnsureIds(api, "3,2", "World search failed", query: "MIAMI");
        EnsureIds(api, "2", "General participant search failed", query: "otto");
        EnsureIds(api, string.Empty, "Search treated text as a pattern", query: "100%");
    }

    private static void CheckWhereSeen(DatabaseApi api)
    {
        using (var seen = JsonDocument.Parse(api.GetUserWhereSeen("usr_target", 50)))
        {
            JsonElement rows = seen.RootElement;
            Ensure(rows.GetArrayLength() == 2, "Where-seen returned the wrong rows");
            Ensure(Same(rows[0][0], "visited") && Same(rows[0][6], "usr_cfriend"), "Visited row lost its creator");
            Ensure(Same(rows[1][0], "sighted") && Same(rows[1][8], "discover") && rows[1][9].GetInt64() == 1, "Sighted row lost its source or mutuals");
            Ensure(Same(rows[1][7], "Hosty"), "Sighted row lost its creator name");
        }

        using (var hosted = JsonDocument.Parse(api.GetUserWhereSeen("usr_host", 50)))
        {
            Ensure(hosted.RootElement.GetArrayLength() == 1 && Same(hosted.RootElement[0][0], "hosted"), "Hosted instances were missed");
        }

        using var with = JsonDocument.Parse(api.GetUserSeenWith("usr_target", Account, 10));
        string together = string.Join(',', with.RootElement.EnumerateArray().Select(row => row[0].GetString() ?? string.Empty).Order(StringComparer.Ordinal));
        Ensure(Same(together, "usr_buddy,usr_friend,usr_pictured"), "Seen-with missed or invented people");
    }

    private static void CheckSightingPatterns(DatabaseApi api)
    {
        using var hosts = JsonDocument.Parse(api.GetTopInstanceHosts(50));
        Ensure(hosts.RootElement.GetArrayLength() == 2, "Top instance hosts returned wrong count");
        Ensure(Same(hosts.RootElement[0][0], "grp_club") && Same(hosts.RootElement[0][1], "Club"), "Top host grp_club mismatch");
        Ensure(hosts.RootElement[1][4].GetInt64() == 1, "Top host friendSightingCount mismatch");

        using var spotted = JsonDocument.Parse(api.GetSpottedPeople(Account, 50));
        string spottedIds = string.Join(',', spotted.RootElement.EnumerateArray().Select(row => row[0].GetString() ?? string.Empty).Order(StringComparer.Ordinal));
        Ensure(Same(spottedIds, "usr_friend,usr_other,usr_pictured,usr_target"), "Spotted people missed or invented users");
    }

    private static void CheckGameLogEntityFilters(DatabaseApi api)
    {
        using var byCreatorId = JsonDocument.Parse(api.SearchSessionsLocationSegments(0, string.Empty, "usr_cfriend", string.Empty, Account, 20));
        Ensure(byCreatorId.RootElement.GetArrayLength() == 1 && Same(byCreatorId.RootElement[0][2], "wrld_c:3~friends(usr_cfriend)"), "Session creator id filter failed");

        using var byGroupName = JsonDocument.Parse(api.SearchSessionsLocationSegments(0, string.Empty, "night club", string.Empty, Account, 20));
        Ensure(byGroupName.RootElement.GetArrayLength() == 1 && Same(byGroupName.RootElement[0][2], "wrld_d:4~group(grp_club)"), "Session group name filter failed");

        using var byParticipant = JsonDocument.Parse(api.SearchSessionsLocationSegments(0, string.Empty, string.Empty, "otto", Account, 20));
        Ensure(byParticipant.RootElement.GetArrayLength() == 1 && Same(byParticipant.RootElement[0][2], "wrld_d:4~group(grp_club)"), "Session participant filter failed");

        using var tableFiltered = JsonDocument.Parse(api.LookupGameLogFiltered([], [], "usr_cfriend", "usr_target", Account, 50));
        Ensure(tableFiltered.RootElement.GetArrayLength() == 2, "Table filtered lookup returned wrong count");

        using var bySightingCreatorLocation = JsonDocument.Parse(api.LookupGameLogFiltered(["Location"], [], "grp_club", string.Empty, Account, 50));
        Ensure(bySightingCreatorLocation.RootElement.GetArrayLength() == 1
            && Same(bySightingCreatorLocation.RootElement[0][4], "wrld_d:4~group(grp_club)"),
            "Table creator id filter leaked unrelated locations");

        using var bySightingCreatorAll = JsonDocument.Parse(api.LookupGameLogFiltered([], [], "grp_club", string.Empty, Account, 50));
        Ensure(bySightingCreatorAll.RootElement.GetArrayLength() == 2
            && bySightingCreatorAll.RootElement.EnumerateArray().All(row => Same(row[4], "wrld_d:4~group(grp_club)")),
            "Table creator id filter across all types leaked unrelated locations");

        using var searchCreatorMismatch = JsonDocument.Parse(api.SearchGameLogFiltered("Room", ["Location"], [], "grp_club", string.Empty, Account, 50));
        Ensure(searchCreatorMismatch.RootElement.GetArrayLength() == 0, "Table search with creator id filter returned unrelated world");

        using var searchCreatorMatch = JsonDocument.Parse(api.SearchGameLogFiltered("Stage", ["Location"], [], "grp_club", string.Empty, Account, 50));
        Ensure(searchCreatorMatch.RootElement.GetArrayLength() == 1
            && Same(searchCreatorMatch.RootElement[0][4], "wrld_d:4~group(grp_club)"),
            "Table search with creator id filter missed matching world");

        using var byCreatorNameAll = JsonDocument.Parse(api.LookupGameLogFiltered([], [], "club", string.Empty, Account, 50));
        Ensure(byCreatorNameAll.RootElement.GetArrayLength() == 2
            && byCreatorNameAll.RootElement.EnumerateArray().All(row => Same(row[4], "wrld_d:4~group(grp_club)")),
            "Table creator name filter leaked unrelated locations");

        using var bySingleLocationParticipant = JsonDocument.Parse(api.LookupGameLogFiltered(["Location"], [], string.Empty, "usr_other", Account, 50));
        Ensure(bySingleLocationParticipant.RootElement.GetArrayLength() == 1
            && Same(bySingleLocationParticipant.RootElement[0][4], "wrld_d:4~group(grp_club)"),
            "Table participant filter leaked unrelated locations");

        using var searchParticipantMismatch = JsonDocument.Parse(api.SearchGameLogFiltered("Chill", ["Location"], [], string.Empty, "usr_other", Account, 50));
        Ensure(searchParticipantMismatch.RootElement.GetArrayLength() == 0, "Table search with participant filter returned unrelated world");

        using var byTargetParticipant = JsonDocument.Parse(api.LookupGameLogFiltered(["Location"], [], string.Empty, "usr_target", Account, 50));
        Ensure(byTargetParticipant.RootElement.GetArrayLength() == 1
            && Same(byTargetParticipant.RootElement[0][4], "wrld_c:3~friends(usr_cfriend)"),
            "Table participant filter for usr_target leaked unrelated locations");

        using var byLocationCreator = JsonDocument.Parse(api.GetGameLogByLocationFiltered("wrld_", [], [], "grp_club", string.Empty, Account, 50));
        Ensure(byLocationCreator.RootElement.GetArrayLength() == 2
            && byLocationCreator.RootElement.EnumerateArray().All(row => Same(row[4], "wrld_d:4~group(grp_club)")),
            "Location game-log creator filter leaked unrelated locations");

        using var byLocationParticipant = JsonDocument.Parse(api.GetGameLogByLocationFiltered("wrld_", ["Location"], [], string.Empty, "usr_other", Account, 50));
        Ensure(byLocationParticipant.RootElement.GetArrayLength() == 1
            && Same(byLocationParticipant.RootElement[0][4], "wrld_d:4~group(grp_club)"),
            "Location game-log participant filter leaked unrelated locations");
    }

    private static void EnsureIds(DatabaseApi api, string expected, string message, string query = "", string creator = "", string participant = "", string source = "")
    {
        using var rows = JsonDocument.Parse(api.SearchInstanceSightings(query, creator, participant, source, string.Empty, string.Empty, 50, 0));
        Ensure(Same(string.Join(',', rows.RootElement.EnumerateArray().Select(row => row[0].GetInt64())), expected), message);
    }

    private static bool Same(JsonElement value, string expected) => Same(value.GetString() ?? string.Empty, expected);

    private static bool Same(string value, string expected) => string.Equals(value, expected, StringComparison.Ordinal);
}
