package com.arkbrowser.android

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

class ArkDbHelper(context: Context) : SQLiteOpenHelper(context, "arkbrowser.sqlite3", null, 1) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS kv(key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID"
        )
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY AUTOINCREMENT, url TEXT NOT NULL, title TEXT NOT NULL, ts INTEGER NOT NULL)"
        )
        db.execSQL(
            "CREATE INDEX IF NOT EXISTS idx_history_ts ON history(ts DESC)"
        )
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS bookmarks(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, url TEXT NOT NULL, title TEXT NOT NULL, ts INTEGER NOT NULL, UNIQUE(kind, url))"
        )
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS downloads(id INTEGER PRIMARY KEY AUTOINCREMENT, url TEXT NOT NULL, path TEXT NOT NULL, state TEXT NOT NULL, total INTEGER NOT NULL, ts INTEGER NOT NULL)"
        )
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS favicons(host TEXT PRIMARY KEY, png BLOB NOT NULL) WITHOUT ROWID"
        )
        seedDefaults(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

    private fun seedDefaults(db: SQLiteDatabase) {
        val ts = System.currentTimeMillis() / 1000L
        val seeds = listOf(
            Triple("speeddial", "https://github.com", "GitHub"),
            Triple("speeddial", "https://www.wikipedia.org", "Wikipedia"),
            Triple("speeddial", "https://duckduckgo.com", "DuckDuckGo"),
            Triple("speeddial", "https://developer.mozilla.org", "MDN Web Docs"),
            Triple("bar", "https://github.com", "GitHub"),
            Triple("bar", "https://news.ycombinator.com", "Hacker News"),
        )
        for ((kind, url, title) in seeds) {
            val cv = ContentValues().apply {
                put("kind", kind)
                put("url", url)
                put("title", title)
                put("ts", ts)
            }
            db.insertWithOnConflict("bookmarks", null, cv, SQLiteDatabase.CONFLICT_IGNORE)
        }
    }

    fun kvGet(key: String): String? {
        readableDatabase.rawQuery("SELECT value FROM kv WHERE key = ?", arrayOf(key)).use { c ->
            return if (c.moveToFirst()) c.getString(0) else null
        }
    }

    fun kvSet(key: String, value: String) {
        val cv = ContentValues().apply {
            put("key", key)
            put("value", value)
        }
        writableDatabase.insertWithOnConflict("kv", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun historyAdd(url: String, title: String): Long {
        val cv = ContentValues().apply {
            put("url", url)
            put("title", title.ifBlank { url })
            put("ts", System.currentTimeMillis() / 1000L)
        }
        return writableDatabase.insert("history", null, cv)
    }

    fun historyListJson(query: String = "", limit: Int = 200): String {
        val arr = JSONArray()
        val pattern = "%$query%"
        readableDatabase.rawQuery(
            "SELECT id, url, title, ts FROM history WHERE url LIKE ? OR title LIKE ? ORDER BY ts DESC LIMIT ?",
            arrayOf(pattern, pattern, limit.coerceIn(1, 1000).toString())
        ).use { c ->
            while (c.moveToNext()) {
                arr.put(JSONObject().apply {
                    put("id", c.getLong(0))
                    put("url", c.getString(1))
                    put("title", c.getString(2))
                    put("ts", c.getLong(3))
                })
            }
        }
        return arr.toString()
    }

    fun historyDelete(id: Long) {
        writableDatabase.delete("history", "id = ?", arrayOf(id.toString()))
    }

    fun historyClear() {
        writableDatabase.delete("history", null, null)
    }

    fun bookmarksListJson(kind: String? = null): String {
        val arr = JSONArray()
        val cursor = if (kind.isNullOrBlank()) {
            readableDatabase.rawQuery("SELECT id, kind, url, title, ts FROM bookmarks ORDER BY ts DESC", null)
        } else {
            readableDatabase.rawQuery("SELECT id, kind, url, title, ts FROM bookmarks WHERE kind = ? ORDER BY ts DESC", arrayOf(kind))
        }
        cursor.use { c ->
            while (c.moveToNext()) {
                arr.put(JSONObject().apply {
                    put("id", c.getLong(0))
                    put("kind", c.getString(1))
                    put("url", c.getString(2))
                    put("title", c.getString(3))
                    put("ts", c.getLong(4))
                })
            }
        }
        return arr.toString()
    }

    fun bookmarksAdd(kind: String, url: String, title: String) {
        val cv = ContentValues().apply {
            put("kind", kind)
            put("url", url)
            put("title", title)
            put("ts", System.currentTimeMillis() / 1000L)
        }
        writableDatabase.insertWithOnConflict("bookmarks", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun bookmarksDelete(id: Long) {
        writableDatabase.delete("bookmarks", "id = ?", arrayOf(id.toString()))
    }

    fun downloadAdd(url: String, path: String, state: String, total: Long) {
        val cv = ContentValues().apply {
            put("url", url)
            put("path", path)
            put("state", state)
            put("total", total)
            put("ts", System.currentTimeMillis() / 1000L)
        }
        writableDatabase.insert("downloads", null, cv)
    }

    fun downloadsListJson(): String {
        val arr = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, url, path, state, total, ts FROM downloads ORDER BY ts DESC LIMIT 200",
            null
        ).use { c ->
            while (c.moveToNext()) {
                arr.put(JSONObject().apply {
                    put("id", c.getLong(0))
                    put("url", c.getString(1))
                    put("path", c.getString(2))
                    put("state", c.getString(3))
                    put("total", c.getLong(4))
                    put("ts", c.getLong(5))
                })
            }
        }
        return arr.toString()
    }

    fun downloadsClear() {
        writableDatabase.delete("downloads", null, null)
    }

    fun clearAllBrowsingData() {
        writableDatabase.delete("history", null, null)
        writableDatabase.delete("favicons", null, null)
    }
}
