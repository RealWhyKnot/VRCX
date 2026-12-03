namespace VRCX.Database;

#if LINUX
public
#else
internal
#endif
sealed partial class DatabaseApi
{
    private const long KeptSightings = 50_000;

    private const string SightingPersonId = "COALESCE(NULLIF(p.user_id, ''), o.user_id, '')";

    private const string SightingPersonName = "COALESCE(NULLIF(p.display_name, ''), NULLIF(o.display_name, ''), '')";

    private const string SightingPersonOwner = "LEFT JOIN picture_owners o ON p.user_id = '' AND p.file_id != '' AND o.file_id = p.file_id AND o.user_id != ''";

    public void AddInstanceSighting(string createdAt, string location, string worldId, string worldName, string creatorId, string creatorName, long userCount, long capacity, string source, string[] userIds, string[] fileIds, string[] displayNames, string[] isFriend)
    {
        if (userIds.Length != fileIds.Length || userIds.Length != displayNames.Length || userIds.Length != isFriend.Length)
        {
            throw new ArgumentException("The sighting people columns must have the same length.", nameof(userIds));
        }

        Store.ExecuteTransaction(() =>
        {
            long sightingId = Insert(
                $"INSERT INTO {UserTable("instance_sightings")} (created_at, location, world_id, world_name, creator_id, creator_name, user_count, capacity, source) VALUES (@created_at, @location, @world_id, @world_name, @creator_id, @creator_name, @user_count, @capacity, @source)",
                ("@created_at", createdAt),
                ("@location", location),
                ("@world_id", worldId),
                ("@world_name", worldName),
                ("@creator_id", creatorId),
                ("@creator_name", creatorName),
                ("@user_count", userCount),
                ("@capacity", capacity),
                ("@source", SightingSources.Contains(source, StringComparer.Ordinal) ? source : string.Empty));
            if (userIds.Length == 0)
            {
                return;
            }

            List<object?[]> rows = [];
            for (int index = 0; index < userIds.Length; index++)
            {
                rows.Add([
                    sightingId,
                    userIds[index],
                    fileIds[index],
                    displayNames[index],
                    string.Equals(isFriend[index], "1", StringComparison.Ordinal) ? 1 : 0,
                ]);
            }
            InsertValueRows($"INSERT OR IGNORE INTO {UserTable("instance_sighting_people")} (sighting_id, user_id, file_id, display_name, is_friend) VALUES", rows);
        });
    }

    public string GetSightingSummary(string id) => Rows($"""
        SELECT s.created_at, s.location, COALESCE(NULLIF(s.world_name, ''), (SELECT w.name FROM cache_world w WHERE w.id = s.world_id), ''),
            (SELECT COUNT(*) FROM {UserTable("instance_sightings")} h WHERE h.creator_id = @id),
            (SELECT MAX(h.created_at) FROM {UserTable("instance_sightings")} h WHERE h.creator_id = @id)
        FROM (SELECT 1) one
        LEFT JOIN {UserTable("instance_sightings")} s ON s.id = (
            SELECT MAX(seen.sighting_id) FROM (
                SELECT p.sighting_id FROM {UserTable("instance_sighting_people")} p WHERE p.user_id = @id
                UNION ALL
                SELECT p.sighting_id FROM picture_owners o
                JOIN {UserTable("instance_sighting_people")} p ON p.file_id = o.file_id
                WHERE o.user_id = @id AND p.user_id = ''
            ) seen)
        """,
        ("@id", id));

    public string GetSightingPeopleFromInstance(string location) => Rows($"""
        WITH seen AS (
            SELECT {SightingPersonId} AS user_id, {SightingPersonName} AS display_name, p.is_friend, s.created_at
            FROM {UserTable("instance_sightings")} s
            JOIN {UserTable("instance_sighting_people")} p ON p.sighting_id = s.id
            {SightingPersonOwner}
            WHERE s.location = @location
        )
        SELECT r.user_id,
            COALESCE(NULLIF(MAX(r.display_name), ''), {ResolvedName("r.user_id")}),
            {SightingFriendFlag("MAX(r.is_friend)", "r.user_id")},
            MIN(r.created_at)
        FROM seen r
        WHERE r.user_id != ''
        GROUP BY r.user_id
        ORDER BY 3 DESC, 2 COLLATE NOCASE
        """,
        ("@location", location));

    private string SightingFriendFlag(string flag, string userId) =>
        $"CASE WHEN {flag} = 1 OR EXISTS (SELECT 1 FROM {UserTable("friend_log_current")} f WHERE f.user_id = {userId}) THEN 1 ELSE 0 END";

    public string GetLocationSightingSummary(string location) => Rows($"""
        SELECT COUNT(*), MAX(user_count), MAX(capacity), MAX(created_at)
        FROM {UserTable("instance_sightings")}
        WHERE location = @location
        """,
        ("@location", location));

    public string GetWorldSightingSummary(string worldId) => Rows($"""
        SELECT COUNT(*), CAST(ROUND(AVG(user_count)) AS INTEGER), MAX(user_count), COUNT(DISTINCT location)
        FROM {UserTable("instance_sightings")}
        WHERE location >= @from AND location < @to AND user_count > 0
        """,
        ("@from", worldId + ":"),
        ("@to", worldId + ";"));

    public void PruneInstanceSightings(long keep)
    {
        string sightings = UserTable("instance_sightings");
        string people = UserTable("instance_sighting_people");
        if (FindSightingPruneBoundary(sightings, keep) is null)
        {
            return;
        }

        Store.ExecuteTransaction(() =>
        {
            if (FindSightingPruneBoundary(sightings, keep) is not long oldest)
            {
                return;
            }

            _ = Run($"DELETE FROM {people} WHERE sighting_id <= @oldest", ("@oldest", oldest));
            _ = Run($"DELETE FROM {sightings} WHERE id <= @oldest", ("@oldest", oldest));
        });
    }

    private long? FindSightingPruneBoundary(string sightings, long keep)
    {
        object[][] rows = Store.Execute($"""
            SELECT (SELECT id FROM {sightings} ORDER BY id DESC LIMIT 1 OFFSET @keep)
            WHERE (SELECT MAX(id) FROM {sightings}) - (SELECT MIN(id) FROM {sightings}) >= @keep
            """, ToArguments([("@keep", keep)]));
        return rows.Length > 0 && rows[0][0] is long oldest ? oldest : null;
    }

    public string GetUnresolvedSightingPictures(string retryFailedBefore, long limit) => Rows($"""
        SELECT p.file_id
        FROM {UserTable("instance_sighting_people")} p
        WHERE p.file_id != '' AND p.user_id = ''
            AND p.file_id NOT IN (
                SELECT file_id FROM picture_owners
                WHERE file_id IS NOT NULL AND (kind != 'failed' OR resolved_at >= @retry_failed_before))
        GROUP BY p.file_id
        ORDER BY MAX(p.sighting_id) DESC
        LIMIT @limit
        """,
        ("@retry_failed_before", retryFailedBefore),
        ("@limit", limit));

    public string GetPictureOwners(long limit) => Rows(
        "SELECT file_id, kind, user_id, display_name FROM picture_owners WHERE kind IN ('user', 'wearer', 'avatar') ORDER BY resolved_at DESC LIMIT @limit",
        ("@limit", limit));

    public void SavePictureOwner(string fileId, string kind, string userId, string displayName, string resolvedAt) =>
        _ = Run(
            "INSERT OR REPLACE INTO picture_owners (file_id, kind, user_id, display_name, resolved_at) VALUES (@file_id, @kind, @user_id, @display_name, @resolved_at)",
            ("@file_id", fileId),
            ("@kind", kind),
            ("@user_id", userId),
            ("@display_name", displayName),
            ("@resolved_at", resolvedAt));

    private void CreateSightingTables()
    {
        string sightings = UserTable("instance_sightings");
        string people = UserTable("instance_sighting_people");
        _ = Run($"CREATE TABLE IF NOT EXISTS {sightings} (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, location TEXT NOT NULL, world_id TEXT NOT NULL DEFAULT '', world_name TEXT NOT NULL DEFAULT '', creator_id TEXT NOT NULL DEFAULT '', creator_name TEXT NOT NULL DEFAULT '', user_count INTEGER NOT NULL DEFAULT 0, capacity INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL DEFAULT '')");
        if (Store.Execute("SELECT 1 FROM pragma_table_info(@table) WHERE name = 'source'", ToArguments([("@table", sightings)])).Length == 0)
        {
            _ = Run($"ALTER TABLE {sightings} ADD COLUMN source TEXT NOT NULL DEFAULT ''");
        }

        _ = Run($"CREATE INDEX IF NOT EXISTS {sightings}_location_idx ON {sightings} (location, created_at)");
        _ = Run($"CREATE INDEX IF NOT EXISTS {sightings}_creator_idx ON {sightings} (creator_id)");
        _ = Run($"CREATE INDEX IF NOT EXISTS {sightings}_created_idx ON {sightings} (created_at DESC)");
        _ = Run($"CREATE INDEX IF NOT EXISTS {sightings}_world_created_idx ON {sightings} (world_id, created_at DESC)");
        _ = Run($"CREATE TABLE IF NOT EXISTS {people} (sighting_id INTEGER NOT NULL, user_id TEXT NOT NULL DEFAULT '', file_id TEXT NOT NULL DEFAULT '', display_name TEXT NOT NULL DEFAULT '', is_friend INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (sighting_id, user_id, file_id)) WITHOUT ROWID");
        _ = Run($"CREATE INDEX IF NOT EXISTS {people}_user_idx ON {people} (user_id)");
        _ = Run($"CREATE INDEX IF NOT EXISTS {people}_file_idx ON {people} (file_id)");
        _ = Run($"DROP INDEX IF EXISTS {people}_name_idx");
    }

    private void CreatePictureOwnerTable()
    {
        _ = Run("CREATE TABLE IF NOT EXISTS picture_owners (file_id TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT '', display_name TEXT NOT NULL DEFAULT '', resolved_at TEXT NOT NULL) WITHOUT ROWID");
        _ = Run("CREATE INDEX IF NOT EXISTS picture_owners_user_idx ON picture_owners (user_id)");
    }
}
