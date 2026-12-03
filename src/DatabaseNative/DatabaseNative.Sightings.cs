using System.Text.Json;
using VRCX.Database;

namespace VRCX;

internal static partial class DatabaseNative
{
    private static void CheckSightingSearch(SQLiteDatabase db, DatabaseApi api)
    {
        Ensure(Number(db, "SELECT COUNT(*) FROM pragma_table_info('usrreview001_instance_sightings') WHERE name = 'source'") == 1, "Sightings are missing the source column");
        Ensure(Number(db, "SELECT COUNT(*) FROM sqlite_schema WHERE name IN ('usrreview001_instance_sightings_created_idx', 'usrreview001_instance_sightings_world_created_idx', 'usrreview001_instance_sighting_people_name_idx', 'usrreview001_feed_gps_location_idx', 'gamelog_location_location_idx')") == 5,
            "The sighting search indexes were not created");
        SeedSightings(api);
        try
        {
            Ensure(Number(db, "SELECT COUNT(*) FROM usrreview001_instance_sightings WHERE source = ''") == 1, "An unknown sighting source was stored");
            CheckSightingFilters(api);
            CheckWhereSeen(api);
        }
        finally
        {
            _ = db.ExecuteNonQuery("""
                DELETE FROM usrreview001_instance_sighting_people;
                DELETE FROM usrreview001_instance_sightings;
                DELETE FROM picture_owners;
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
        _ = api.AddGamelogJoinLeave("2026-11-23T10:00:00.000Z", "OnPlayerLeft", "Target", "wrld_c:3~friends(usr_cfriend)", "usr_target", 3_600_000);
        _ = api.AddGamelogJoinLeave("2026-11-23T09:30:00.000Z", "OnPlayerLeft", "Buddy", "wrld_c:3~friends(usr_cfriend)", "usr_buddy", 600_000);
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

    private static void EnsureIds(DatabaseApi api, string expected, string message, string query = "", string creator = "", string participant = "", string source = "")
    {
        using var rows = JsonDocument.Parse(api.SearchInstanceSightings(query, creator, participant, source, string.Empty, string.Empty, 50, 0));
        Ensure(Same(string.Join(',', rows.RootElement.EnumerateArray().Select(row => row[0].GetInt64())), expected), message);
    }

    private static bool Same(JsonElement value, string expected) => Same(value.GetString() ?? string.Empty, expected);

    private static bool Same(string value, string expected) => string.Equals(value, expected, StringComparison.Ordinal);
}
