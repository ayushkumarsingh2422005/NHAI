import * as SQLite from 'expo-sqlite';
import { DB_NAME } from '../constants/app';

let dbPromise;
let initDone = false;

function bindParams(values) {
  return values.map((value, index) => {
    if (value === undefined || value === null) {
      throw new Error(`Missing database value at index ${index}`);
    }
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'number') {
      if (Number.isNaN(value)) return 0;
      return value;
    }
    return String(value);
  });
}

async function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(DB_NAME);
  }
  const db = await dbPromise;
  if (!db) {
    throw new Error('SQLite database could not be opened.');
  }
  return db;
}

export async function initDb() {
  if (initDone) return;

  const db = await getDb();
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      face_vector TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS auth_events (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      confidence REAL NOT NULL,
      liveness_passed INTEGER NOT NULL,
      is_synced INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);
  await db.execAsync(
    'CREATE INDEX IF NOT EXISTS idx_auth_events_synced ON auth_events(is_synced);'
  );

  initDone = true;
}

async function run(sql, params = []) {
  const db = await getDb();
  return db.runAsync(sql, bindParams(params));
}

async function getFirst(sql, params = []) {
  const db = await getDb();
  return db.getFirstAsync(sql, bindParams(params));
}

async function getAll(sql, params = []) {
  const db = await getDb();
  return db.getAllAsync(sql, bindParams(params));
}

export async function upsertUser(user) {
  await initDb();

  const id = String(user?.id ?? '').trim();
  const name = String(user?.name ?? '').trim();
  const faceVector =
    typeof user?.face_vector === 'string'
      ? user.face_vector
      : JSON.stringify(user?.face_vector ?? []);
  const createdAt = String(user?.created_at ?? new Date().toISOString());

  if (!id || !name || !faceVector || faceVector === '[]') {
    throw new Error('Invalid user data: id, name, and face template are required.');
  }

  const existing = await getFirst('SELECT id FROM users WHERE id = ? LIMIT 1', [id]);
  if (existing) {
    await run('UPDATE users SET name = ?, face_vector = ? WHERE id = ?', [name, faceVector, id]);
  } else {
    await run('INSERT INTO users (id, name, face_vector, created_at) VALUES (?, ?, ?, ?)', [
      id,
      name,
      faceVector,
      createdAt,
    ]);
  }
}

export async function getUserById(userId) {
  await initDb();
  return getFirst('SELECT * FROM users WHERE id = ? LIMIT 1', [String(userId).trim()]);
}

export async function listUsers() {
  await initDb();
  return getAll('SELECT * FROM users ORDER BY created_at DESC');
}

export async function insertAuthEvent(event) {
  await initDb();

  await run(
    `INSERT INTO auth_events (id, user_id, event_type, confidence, liveness_passed, is_synced, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      String(event.id),
      String(event.userId),
      String(event.eventType),
      Number(event.confidence) || 0,
      event.livenessPassed ? 1 : 0,
      0,
      String(event.createdAt),
    ]
  );
}

export async function getPendingEvents(limit = 25) {
  await initDb();
  return getAll(
    'SELECT * FROM auth_events WHERE is_synced = 0 ORDER BY created_at ASC LIMIT ?',
    [Math.max(1, Math.floor(Number(limit) || 25))]
  );
}

export async function markEventsAsSynced(eventIds) {
  if (!eventIds?.length) return;
  await initDb();
  const db = await getDb();
  const ids = eventIds.map((id) => String(id));
  const placeholders = ids.map(() => '?').join(', ');
  await db.runAsync(
    `UPDATE auth_events SET is_synced = 1 WHERE id IN (${placeholders})`,
    bindParams(ids)
  );
}

export async function purgeSyncedEvents() {
  await initDb();
  await run('DELETE FROM auth_events WHERE is_synced = 1');
}

export async function getRecentEvents(limit = 20) {
  await initDb();
  return getAll('SELECT * FROM auth_events ORDER BY created_at DESC LIMIT ?', [
    Math.max(1, Math.floor(Number(limit) || 20)),
  ]);
}
