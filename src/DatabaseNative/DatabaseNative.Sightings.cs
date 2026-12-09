using System.Diagnostics;
using System.Globalization;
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
            CheckSightingPeople(api);
            CheckSightingPatterns(api);
            CheckGameLogEntityFilters(api);
            CheckSightingJoins(api);
        }
        finally
        {
            _ = db.ExecuteNonQuery("""
                DELETE FROM usrreview001_instance_sighting_people;
                DELETE FROM usrreview001_instance_sightings;
                DELETE FROM picture_owners;
                DELETE FROM gamelog_location;
                DELETE FROM gamelog_join_leave;
                DELETE FROM usrreview001_friend_log_current;
                DELETE FROM usrreview001_feed_gps;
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
        _ = api.AddFeedGps("2026-11-19T09:00:00.000Z", "usr_target", "Target", "wrld_e:5", "Empty Room", string.Empty, 0, string.Empty);
        api.SetFriendLogCurrent("usr_buddy", "Buddy", "known", 1);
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

    private static void CheckSightingJoins(DatabaseApi api)
    {
        api.AddInstanceSighting("2026-11-25T10:00:00.000Z", "wrld_f:6~private(usr_host)", "wrld_f", "Snow Lodge", "usr_host", "Hosty", 4, 16, "applied", [], [], [], []);
        api.AddInstanceSighting("2026-11-26T10:00:00.000Z", "wrld_g:7", "wrld_g", "Silent Night", "", "", 3, 10, "discover", ["usr_ann"], ["file_a"], ["Ann"], ["0"]);
        api.AddInstanceSighting("2026-11-25T10:02:00.000Z", "wrld_f:6~private(usr_host)", "wrld_f", "Snow Lodge", "usr_host", "Hosty", 4, 16, "discover", [], [], [], []);
        _ = api.AddGamelogJoinLeave("2026-11-25T09:30:00.000Z", "OnPlayerJoined", "Departed", "wrld_f:6~private(usr_host)", "usr_left", 0);
        _ = api.AddGamelogJoinLeave("2026-11-25T09:50:00.000Z", "OnPlayerLeft", "Departed", "wrld_f:6~private(usr_host)", "usr_left", 1_200_000);
        _ = api.AddGamelogJoinLeave("2026-11-25T10:01:00.000Z", "OnPlayerJoined", "Selfie Q", "wrld_f:6~private(usr_host)", "usr_review001", 0);
        _ = api.AddGamelogJoinLeave("2026-11-25T10:05:00.000Z", "OnPlayerJoined", "Lena", "wrld_f:6~private(usr_host)", "usr_lena", 0);
        _ = api.AddGamelogJoinLeave("2026-11-25T11:05:00.000Z", "OnPlayerLeft", "Lena", "wrld_f:6~private(usr_host)", "usr_lena", 3_600_000);
        _ = api.AddGamelogJoinLeave("2026-11-28T10:05:00.000Z", "OnPlayerJoined", "Latecomer", "wrld_f:6~private(usr_host)", "usr_late", 0);
        EnsureIds(api, "4,5", "A person who joined was not ranked above a world name match", query: "len");
        EnsureIds(api, "4", "Participant id search missed a joined player", participant: "usr_lena");
        EnsureIds(api, "4", "Participant name search missed a joined player", participant: "lena");
        EnsureIds(api, string.Empty, "Search matched a player who already left before the sighting", query: "departed");
        EnsureIds(api, string.Empty, "Search matched a join from another day", query: "latecomer");
        EnsureIds(api, string.Empty, "Search matched my own join", query: "selfie");
        using var rows = JsonDocument.Parse(api.SearchInstanceSightings("len", string.Empty, string.Empty, string.Empty, string.Empty, string.Empty, 50, 0));
        JsonElement lodge = rows.RootElement[0];
        Ensure(Same(lodge[8], "0\u001eusr_lena\u001eLena") && lodge[9].GetInt64() == 1, "Joined players were not listed once on their sighting");
    }

    private static void CheckWhereSeen(DatabaseApi api)
    {
        using (var seen = JsonDocument.Parse(api.GetUserWhereSeen("usr_target", 50)))
        {
            JsonElement rows = seen.RootElement;
            Ensure(rows.GetArrayLength() == 3, "Where-seen returned the wrong rows");
            Ensure(Same(rows[0][0], "visited") && Same(rows[0][6], "usr_cfriend"), "Visited row lost its creator");
            Ensure(Same(rows[0][9], "usr_buddy") && Same(rows[0][10], "Buddy") && rows[0][11].GetInt64() == 1, "Visited row lost its friends or details");
            Ensure(Same(rows[1][0], "sighted") && Same(rows[1][8], "discover"), "Sighted row lost its source");
            Ensure(Same(rows[1][7], "Hosty"), "Sighted row lost its creator name");
            Ensure(Same(rows[1][9], "usr_friend") && Same(rows[1][10], "Friendly") && rows[1][11].GetInt64() == 1, "Sighted row lost its friends or details");
            Ensure(Same(rows[2][0], "friend_gps") && Same(rows[2][9], string.Empty) && rows[2][11].GetInt64() == 0, "A bare GPS row claimed details");
        }

        using var hosted = JsonDocument.Parse(api.GetUserWhereSeen("usr_host", 50));
        JsonElement host = hosted.RootElement;
        Ensure(host.GetArrayLength() == 1 && Same(host[0][0], "hosted"), "Hosted instances were missed");
        Ensure(Same(host[0][9], "usr_friend") && Same(host[0][10], "Friendly") && host[0][11].GetInt64() == 1, "Hosted row lost its friends or details");
    }

    private static void CheckSightingPeople(DatabaseApi api)
    {
        using (var people = JsonDocument.Parse(api.GetSightingPeopleFromInstance("wrld_a:1~private(usr_host)")))
        {
            JsonElement rows = people.RootElement;
            Ensure(Same(Column(rows, 0), "usr_friend,usr_pictured,usr_target"), "Sighting people missed or invented users");
            Ensure(Same(Column(rows, 1), "Friendly,Pic Person,Target"), "Sighting people lost their names");
            Ensure(Same(string.Join(',', rows.EnumerateArray().Select(row => row[2].GetInt64())), "1,0,0"), "Sighting people lost their friend flags");
            Ensure(rows.EnumerateArray().All(row => Same(row[3], "2026-11-20T10:00:00.000Z")), "Sighting people lost their sighting time");
        }

        using (var empty = JsonDocument.Parse(api.GetSightingPeopleFromInstance("wrld_b:3")))
        {
            Ensure(empty.RootElement.GetArrayLength() == 0, "An empty sighting returned people");
        }

        using var search = JsonDocument.Parse(api.SearchInstanceSightings(string.Empty, "usr_host", string.Empty, string.Empty, string.Empty, string.Empty, 50, 0));
        string[] found = (search.RootElement[0][8].GetString() ?? string.Empty).Split('\u001f');
        Ensure(found.Length == 3 && Same(found[0], "1\u001eusr_friend\u001eFriendly") && Same(found[1], "0\u001eusr_pictured\u001ePic Person"),
            "Sighting search lost person ids or friend flags");
    }

    private static void CheckRealSightings(SQLiteDatabase db, DatabaseApi api)
    {
        object[][] accounts = db.Execute("""
            SELECT substr(name, 1, length(name) - length('_instance_sightings')) FROM sqlite_schema
            WHERE type = 'table' AND name LIKE '%\_instance\_sightings' ESCAPE '\'
            """);
        foreach (string account in accounts.Select(row => Convert.ToString(row[0], CultureInfo.InvariantCulture) ?? string.Empty))
        {
            if (Number(db, $"SELECT COUNT(*) FROM {account}_instance_sightings") == 0)
            {
                continue;
            }

            api.InitializeAccount(account);
            CheckRealAccountSightings(db, api, account);
        }
        api.InitializeAccount("usr_review001");
    }

    private static void CheckRealAccountSightings(SQLiteDatabase db, DatabaseApi api, string account)
    {
        object[][] quiet = db.Execute($"""
            SELECT s.location FROM {account}_instance_sightings s
            JOIN {account}_instance_sighting_people p ON p.sighting_id = s.id AND p.user_id != ''
            WHERE NOT EXISTS (SELECT 1 FROM gamelog_join_leave g WHERE g.location = s.location)
            ORDER BY s.id DESC LIMIT 1
            """);
        int peopleCount = 0;
        if (quiet.Length > 0)
        {
            using var people = JsonDocument.Parse(api.GetSightingPeopleFromInstance(Convert.ToString(quiet[0][0], CultureInfo.InvariantCulture) ?? string.Empty));
            peopleCount = people.RootElement.GetArrayLength();
            Ensure(peopleCount > 0, "A sighted location with people returned nobody");
            Ensure(people.RootElement.EnumerateArray().All(row => (row[0].GetString() ?? string.Empty).Length > 0), "Sighting people returned a blank user id");
        }

        object[][] busiest = db.Execute($"""
            SELECT p.user_id FROM {account}_instance_sighting_people p WHERE p.user_id != ''
            GROUP BY p.user_id ORDER BY COUNT(*) DESC LIMIT 1
            """);
        if (busiest.Length == 0)
        {
            return;
        }

        var watch = Stopwatch.StartNew();
        using var seen = JsonDocument.Parse(api.GetUserWhereSeen(Convert.ToString(busiest[0][0], CultureInfo.InvariantCulture) ?? string.Empty, 300));
        watch.Stop();
        JsonElement rows = seen.RootElement;
        Ensure(rows.GetArrayLength() > 0, "Where-seen returned nothing for the most-sighted user");
        int named = 0;
        foreach (JsonElement row in rows.EnumerateArray())
        {
            string[] ids = SplitList(row[9]);
            string[] names = SplitList(row[10]);
            Ensure(ids.Length == names.Length, "Where-seen friend ids and names are out of step");
            Ensure(names.All(name => name.Length > 0), "Where-seen returned a blank friend name");
            named += names.Length;
        }

        using var search = JsonDocument.Parse(api.SearchInstanceSightings(string.Empty, string.Empty, string.Empty, string.Empty, string.Empty, string.Empty, 200, 0));
        Ensure(search.RootElement.EnumerateArray().All(row => SplitList(row[8]).All(person => person.Split('\u001e').Length == 3)), "Sighting search returned a malformed person");
        var searchWatch = Stopwatch.StartNew();
        using var ranked = JsonDocument.Parse(api.SearchInstanceSightings("len", string.Empty, string.Empty, string.Empty, string.Empty, string.Empty, 1000, 0));
        searchWatch.Stop();
        Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"Passed real sightings: {peopleCount} people at a quiet location, {rows.GetArrayLength()} where-seen rows with {named} friend names in {watch.ElapsedMilliseconds} ms, {ranked.RootElement.GetArrayLength()} ranked search rows in {searchWatch.ElapsedMilliseconds} ms"));
    }

    private static string[] SplitList(JsonElement value) =>
        (value.GetString() ?? string.Empty).Split('\u001f', StringSplitOptions.RemoveEmptyEntries);

    private static string Column(JsonElement rows, int index) => string.Join(',', rows.EnumerateArray().Select(row => row[index].GetString() ?? string.Empty));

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
