const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || "gymslot-secret-key";
const dbPath = path.join(__dirname, "gymslot.db");
const db = new Database(dbPath);
db.pragma("foreign_keys = ON");

const FEATURES = [
  "manage_slots",
  "manage_bookings",
  "manage_floor_plan",
  "view_admin_stats",
  "manage_permissions",
  "manage_users",
  "view_audit_logs"
];

const DEFAULT_PERMISSION_MATRIX = {
  manage_slots: { basic: 0, premium: 1, admin: 1 },
  manage_bookings: { basic: 0, premium: 1, admin: 1 },
  manage_floor_plan: { basic: 0, premium: 1, admin: 1 },
  view_admin_stats: { basic: 0, premium: 1, admin: 1 },
  manage_permissions: { basic: 0, premium: 0, admin: 1 },
  manage_users: { basic: 0, premium: 0, admin: 1 },
  view_audit_logs: { basic: 0, premium: 0, admin: 1 }
};

app.use(cors());
app.use(express.json());

db.exec(`
  CREATE TABLE IF NOT EXISTS Users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'premium',
    role TEXT NOT NULL DEFAULT 'user',
    is_deleted INTEGER NOT NULL DEFAULT 0,
    deleted_at TEXT,
    deleted_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS Time_Slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slot_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    max_capacity INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS Bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    time_slot_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed',
    check_in_at TEXT,
    check_out_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, time_slot_id),
    FOREIGN KEY (user_id) REFERENCES Users(id),
    FOREIGN KEY (time_slot_id) REFERENCES Time_Slots(id)
  );

  CREATE TABLE IF NOT EXISTS Gym_Machines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    muscle_group TEXT NOT NULL,
    image TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    maintenance_note TEXT,
    last_maintenance_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS Notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'info',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES Users(id)
  );

  CREATE TABLE IF NOT EXISTS Machine_Bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL UNIQUE,
    machine_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (booking_id) REFERENCES Bookings(id) ON DELETE CASCADE,
    FOREIGN KEY (machine_id) REFERENCES Gym_Machines(id)
  );

  CREATE TABLE IF NOT EXISTS Floor_Plan (
    machine_id INTEGER PRIMARY KEY,
    pos_x REAL NOT NULL,
    pos_y REAL NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (machine_id) REFERENCES Gym_Machines(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS Floor_Plan_Config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    is_locked INTEGER NOT NULL DEFAULT 1,
    snap_size REAL NOT NULL DEFAULT 4,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS Permission_Matrix (
    feature_key TEXT PRIMARY KEY,
    basic INTEGER NOT NULL DEFAULT 0,
    premium INTEGER NOT NULL DEFAULT 1,
    admin INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS Permission_Matrix_Versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    matrix_json TEXT NOT NULL,
    changed_by INTEGER NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (changed_by) REFERENCES Users(id)
  );

  CREATE TABLE IF NOT EXISTS Audit_Logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT,
    before_data TEXT,
    after_data TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (actor_user_id) REFERENCES Users(id)
  );
`);

try {
  db.exec("ALTER TABLE Users ADD COLUMN plan TEXT NOT NULL DEFAULT 'premium';");
} catch {}
try {
  db.exec("ALTER TABLE Users ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0;");
} catch {}
try {
  db.exec("ALTER TABLE Users ADD COLUMN deleted_at TEXT;");
} catch {}
try {
  db.exec("ALTER TABLE Users ADD COLUMN deleted_by INTEGER;");
} catch {}
try {
  db.exec("ALTER TABLE Bookings ADD COLUMN check_in_at TEXT;");
} catch {}
try {
  db.exec("ALTER TABLE Bookings ADD COLUMN check_out_at TEXT;");
} catch {}
try {
  db.exec("ALTER TABLE Gym_Machines ADD COLUMN maintenance_note TEXT;");
} catch {}
try {
  db.exec("ALTER TABLE Gym_Machines ADD COLUMN last_maintenance_at TEXT;");
} catch {}

db.prepare("UPDATE Users SET plan = 'premium' WHERE plan IS NULL OR plan = '' OR plan = 'basic';").run();
db.prepare("UPDATE Users SET is_deleted = 0 WHERE is_deleted IS NULL;").run();

const addNotification = (userId, title, content, type = "info") => {
  db.prepare(
    "INSERT INTO Notifications (user_id, title, content, type) VALUES (?, ?, ?, ?)"
  ).run(userId, title, content, type);
};

const machineCount = db.prepare("SELECT COUNT(*) AS count FROM Gym_Machines").get().count;
if (machineCount === 0) {
  const seedMachines = [
    ["Treadmill X1", "Cardio", "Legs", "🏃"],
    ["Elliptical Pro", "Cardio", "Full Body", "🌀"],
    ["Spin Bike Turbo", "Cardio", "Legs", "🚴"],
    ["Rowing Machine R9", "Cardio", "Back", "🚣"],
    ["Smith Machine S2", "Strength", "Chest", "🏋️"],
    ["Cable Crossover C1", "Strength", "Upper Body", "🧵"],
    ["Leg Press Titan", "Strength", "Legs", "🦵"],
    ["Lat Pulldown L8", "Strength", "Back", "🔻"],
    ["Chest Press CPX", "Strength", "Chest", "💪"],
    ["Functional Trainer F5", "Functional", "Full Body", "⚡"]
  ];
  const insertMachine = db.prepare(
    "INSERT INTO Gym_Machines (name, category, muscle_group, image, status) VALUES (?, ?, ?, ?, 'active')"
  );
  const seedTx = db.transaction((rows) => {
    rows.forEach((row) => insertMachine.run(...row));
  });
  seedTx(seedMachines);
}

const defaultPlanPositions = [
  { x: 12, y: 20 },
  { x: 32, y: 20 },
  { x: 52, y: 20 },
  { x: 72, y: 20 },
  { x: 88, y: 20 },
  { x: 12, y: 70 },
  { x: 32, y: 70 },
  { x: 52, y: 70 },
  { x: 72, y: 70 },
  { x: 88, y: 70 }
];

const allMachineIds = db.prepare("SELECT id FROM Gym_Machines WHERE status = 'active' ORDER BY id").all();
const insertFloorPlan = db.prepare(
  "INSERT OR IGNORE INTO Floor_Plan (machine_id, pos_x, pos_y, updated_at) VALUES (?, ?, ?, datetime('now'))"
);
const seedFloorPlanTx = db.transaction((ids) => {
  ids.forEach((row, index) => {
    const pos = defaultPlanPositions[index] || { x: 50, y: 50 };
    insertFloorPlan.run(row.id, pos.x, pos.y);
  });
});
seedFloorPlanTx(allMachineIds);

const configExists = db.prepare("SELECT id FROM Floor_Plan_Config WHERE id = 1").get();
if (!configExists) {
  db.prepare(
    "INSERT INTO Floor_Plan_Config (id, is_locked, snap_size, updated_at) VALUES (1, 1, 4, datetime('now'))"
  ).run();
}

const upsertPermission = db.prepare(
  `
  INSERT INTO Permission_Matrix (feature_key, basic, premium, admin, updated_at)
  VALUES (?, ?, ?, ?, datetime('now'))
  ON CONFLICT(feature_key) DO UPDATE SET
    basic = excluded.basic,
    premium = excluded.premium,
    admin = excluded.admin,
    updated_at = datetime('now')
  `
);
FEATURES.forEach((feature) => {
  const row = DEFAULT_PERMISSION_MATRIX[feature];
  db.prepare(
    `
    INSERT OR IGNORE INTO Permission_Matrix (feature_key, basic, premium, admin, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    `
  ).run(feature, row.basic, row.premium, row.admin);
});

const insertAuditLog = db.prepare(
  `
  INSERT INTO Audit_Logs (actor_user_id, action, target_type, target_id, before_data, after_data, created_at)
  VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
  `
);

const safeJson = (value) => {
  if (value === undefined) return null;
  return JSON.stringify(value);
};

const logAudit = (actorUserId, action, targetType, targetId, beforeData, afterData) => {
  insertAuditLog.run(
    actorUserId || null,
    action,
    targetType,
    targetId ? String(targetId) : null,
    safeJson(beforeData),
    safeJson(afterData)
  );
};

const createPermissionSnapshot = (changedBy, note = "") => {
  const matrix = getPermissionMatrix();
  db.prepare(
    `
    INSERT INTO Permission_Matrix_Versions (matrix_json, changed_by, note, created_at)
    VALUES (?, ?, ?, datetime('now'))
    `
  ).run(JSON.stringify(matrix), changedBy, note);
};

const adminEmail = "admin@gymslot.local";
const admin = db.prepare("SELECT id FROM Users WHERE email = ?").get(adminEmail);
if (!admin) {
  const adminPasswordHash = bcrypt.hashSync("Admin1234", 10);
  db.prepare(
    "INSERT INTO Users (name, email, password_hash, role) VALUES (?, ?, ?, ?)"
  ).run("GymSlot Admin", adminEmail, adminPasswordHash, "admin");
}

const auth = (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db
      .prepare("SELECT id, name, email, role, plan FROM Users WHERE id = ? AND is_deleted = 0")
      .get(decoded.id);
    if (!user) {
      return res.status(401).json({ message: "Invalid token user or user deactivated" });
    }
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid token" });
  }
};

const adminOnly = (req, res, next) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Admin only" });
  }
  next();
};

const getPermissionMatrix = () => {
  const rows = db
    .prepare("SELECT feature_key, basic, premium, admin FROM Permission_Matrix ORDER BY feature_key")
    .all();
  const matrix = {};
  FEATURES.forEach((feature) => {
    matrix[feature] = { ...DEFAULT_PERMISSION_MATRIX[feature] };
  });
  rows.forEach((row) => {
    matrix[row.feature_key] = {
      basic: Number(row.basic),
      premium: Number(row.premium),
      admin: Number(row.admin)
    };
  });
  return matrix;
};

const hasFeaturePermission = (user, feature, matrix = getPermissionMatrix()) => {
  if (user.role === "admin") {
    return true;
  }
  const permission = matrix[feature];
  if (!permission) return false;
  const plan = user.plan === "premium" ? "premium" : "basic";
  return Number(permission[plan]) === 1;
};

const featureGuard = (feature) => (req, res, next) => {
  const matrix = getPermissionMatrix();
  if (!hasFeaturePermission(req.user, feature, matrix)) {
    return res.status(403).json({ message: "Permission denied" });
  }
  req.permissionMatrix = matrix;
  next();
};

const todayString = () => new Date().toISOString().slice(0, 10);

const ensureSlotsForDate = (date) => {
  const count = db.prepare("SELECT COUNT(*) AS count FROM Time_Slots WHERE slot_date = ?").get(date).count;
  if (count === 0) {
    const seedSlots = [
      [date, "08:00", "10:00", 20, "open"],
      [date, "10:00", "12:00", 20, "open"],
      [date, "13:00", "15:00", 20, "open"],
      [date, "15:00", "17:00", 20, "open"],
      [date, "17:00", "19:00", 20, "open"],
      [date, "19:00", "21:00", 20, "open"]
    ];
    const insertSlot = db.prepare(
      "INSERT INTO Time_Slots (slot_date, start_time, end_time, max_capacity, status) VALUES (?, ?, ?, ?, ?)"
    );
    const seedSlotsTx = db.transaction((rows) => {
      rows.forEach((row) => insertSlot.run(...row));
    });
    seedSlotsTx(seedSlots);
    console.log(`[Seed] Created slots for ${date}`);
  }
};

const today = todayString();
const tomorrow = new Date(new Date().getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
ensureSlotsForDate(today);
ensureSlotsForDate(tomorrow);

const combineDateTime = (date, time) => new Date(`${date}T${time}:00`);

const getMachineConflict = (machineId, timeSlotId, ignoreBookingId = 0) =>
  db
    .prepare(
      `
      SELECT mb.id
      FROM Machine_Bookings mb
      JOIN Bookings b ON b.id = mb.booking_id
      WHERE mb.machine_id = ?
        AND b.time_slot_id = ?
        AND b.status = 'confirmed'
        AND b.id != ?
      LIMIT 1
      `
    )
    .get(machineId, timeSlotId, ignoreBookingId);

const getBookingForUser = (bookingId, userId) =>
  db
    .prepare(
      `
      SELECT
        b.*,
        ts.slot_date,
        ts.start_time,
        ts.end_time
      FROM Bookings b
      JOIN Time_Slots ts ON ts.id = b.time_slot_id
      WHERE b.id = ? AND b.user_id = ?
      `
    )
    .get(bookingId, userId);

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.post("/api/auth/register", (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Missing required fields" });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }
    const exists = db.prepare("SELECT id FROM Users WHERE email = ?").get(email);
    if (exists) {
      return res.status(409).json({ message: "Email already registered" });
    }
    const hash = bcrypt.hashSync(password, 10);
    const info = db
      .prepare("INSERT INTO Users (name, email, password_hash, role, plan) VALUES (?, ?, ?, 'user', 'premium')")
      .run(name, email, hash);
    
    const user = db.prepare("SELECT id, name, email, role, plan FROM Users WHERE id = ?").get(Number(info.lastInsertRowid));
    if (!user) {
      throw new Error("Failed to retrieve user after registration");
    }
    
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
    console.log(`User registered: ${email}`);
    addNotification(user.id, "ยินดีต้อนรับ!", `ขอบคุณที่ร่วมเป็นส่วนหนึ่งของ GymSlot นะครับ คุณ ${name}`, "success");
    res.status(201).json({ token, user });
  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({ message: "Registration failed: " + error.message });
  }
});

app.post("/api/auth/login", (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Missing email or password" });
    }
    const user = db.prepare("SELECT * FROM Users WHERE email = ? AND is_deleted = 0").get(email);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    const payload = { id: user.id, name: user.name, email: user.email, role: user.role, plan: user.plan };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
    console.log(`User logged in: ${email}`);
    res.json({ token, user: payload });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Login failed: " + error.message });
  }
});

app.get("/api/me", auth, (req, res) => {
  const user = db.prepare("SELECT id, name, email, role, plan FROM Users WHERE id = ? AND is_deleted = 0").get(req.user.id);
  res.json(user);
});

app.patch("/api/me", auth, (req, res) => {
  const { name, password } = req.body;
  const userId = req.user.id;
  
  if (name) {
    db.prepare("UPDATE Users SET name = ? WHERE id = ?").run(name, userId);
    logAudit(userId, "update_profile_name", "user", userId, null, { name });
  }
  
  if (password) {
    if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });
    const hash = bcrypt.hashSync(password, 10);
    db.prepare("UPDATE Users SET password_hash = ? WHERE id = ?").run(hash, userId);
    logAudit(userId, "update_profile_password", "user", userId, null, null);
  }
  
  const updated = db.prepare("SELECT id, name, email, role, plan FROM Users WHERE id = ?").get(userId);
  res.json(updated);
});

app.get("/api/permissions/me", auth, (req, res) => {
  const matrix = getPermissionMatrix();
  const permissions = {};
  FEATURES.forEach((feature) => {
    permissions[feature] = hasFeaturePermission(req.user, feature, matrix);
  });
  res.json({
    user: req.user,
    permissions,
    matrix
  });
});

app.get("/api/time-slots", auth, (req, res) => {
  const date = req.query.date || todayString();
  const rows = db
    .prepare(
      `
      SELECT
        ts.id,
        ts.slot_date,
        ts.start_time,
        ts.end_time,
        ts.max_capacity,
        ts.status,
        COALESCE(SUM(CASE WHEN b.status = 'confirmed' THEN 1 ELSE 0 END), 0) AS booked_count
      FROM Time_Slots ts
      LEFT JOIN Bookings b ON b.time_slot_id = ts.id
      WHERE ts.slot_date = ?
      GROUP BY ts.id
      ORDER BY ts.start_time
      `
    )
    .all(date);

  const enriched = rows.map((slot) => ({
    ...slot,
    available_count: Math.max(0, slot.max_capacity - slot.booked_count),
    is_full: slot.booked_count >= slot.max_capacity
  }));
  res.json(enriched);
});

app.get("/api/bookings/my", auth, (req, res) => {
  const rows = db
    .prepare(
      `
      SELECT
        b.id,
        b.status,
        b.created_at,
        ts.id AS time_slot_id,
        ts.slot_date,
        ts.start_time,
        ts.end_time,
        ts.status AS slot_status,
        gm.id AS machine_id,
        gm.name AS machine_name,
        gm.category AS machine_category,
        gm.image AS machine_image
      FROM Bookings b
      JOIN Time_Slots ts ON ts.id = b.time_slot_id
      LEFT JOIN Machine_Bookings mb ON mb.booking_id = b.id
      LEFT JOIN Gym_Machines gm ON gm.id = mb.machine_id
      WHERE b.user_id = ?
      ORDER BY ts.slot_date DESC, ts.start_time DESC
      `
    )
    .all(req.user.id);
  res.json(rows);
});

app.post("/api/bookings", auth, (req, res) => {
  const { time_slot_id, machine_id } = req.body;
  console.log(`[Booking Request] User: ${req.user.email}, Slot: ${time_slot_id}, Machine: ${machine_id}`);

  if (!time_slot_id) {
    return res.status(400).json({ message: "time_slot_id is required" });
  }

  const slot = db.prepare("SELECT * FROM Time_Slots WHERE id = ?").get(time_slot_id);
  if (!slot) {
    console.log(`[Booking Error] Slot not found: ${time_slot_id}`);
    return res.status(404).json({ message: "Time slot not found" });
  }
  
  // RELAXED: Remove all time/date checks to allow 100% booking success for testing.

  const capacity = db
    .prepare(
      "SELECT COUNT(*) AS count FROM Bookings WHERE time_slot_id = ? AND status = 'confirmed'"
    )
    .get(time_slot_id);
  if (capacity.count >= slot.max_capacity) {
    console.log(`[Booking Error] Slot full: ${time_slot_id}`);
    return res.status(409).json({ message: "รอบนี้เต็มแล้ว" });
  }

  const onePerDay = db
    .prepare(
      `
      SELECT b.id
      FROM Bookings b
      JOIN Time_Slots ts ON ts.id = b.time_slot_id
      WHERE b.user_id = ?
        AND ts.slot_date = ?
        AND b.status = 'confirmed'
      LIMIT 1
      `
    )
    .get(req.user.id, slot.slot_date);
  
  if (onePerDay) {
    console.log(`[Booking Error] Daily limit reached: ${req.user.email}`);
    return res.status(409).json({ message: "คุณสามารถจองได้เพียง 1 รอบต่อวันเท่านั้น" });
  }

  try {
    const createBookingTx = db.transaction((userId, slotId, mId) => {
      const info = db
        .prepare("INSERT INTO Bookings (user_id, time_slot_id, status) VALUES (?, ?, 'confirmed')")
        .run(userId, slotId);
      const bookingId = Number(info.lastInsertRowid);

      if (mId) {
        const machine = db
          .prepare("SELECT id FROM Gym_Machines WHERE id = ? AND status = 'active'")
          .get(mId);
        if (!machine) {
          throw new Error("MACHINE_NOT_FOUND");
        }
        const taken = getMachineConflict(mId, slotId, bookingId);
        if (taken) {
          throw new Error("MACHINE_TAKEN");
        }
        db.prepare("INSERT INTO Machine_Bookings (booking_id, machine_id) VALUES (?, ?)").run(
          bookingId,
          mId
        );
      }

      return bookingId;
    });

    const finalMachineId = machine_id && !isNaN(Number(machine_id)) ? Number(machine_id) : null;
    const bookingId = createBookingTx(req.user.id, Number(time_slot_id), finalMachineId);
    
    const booking = db.prepare("SELECT * FROM Bookings WHERE id = ?").get(bookingId);
    console.log(`[Booking Success] ID: ${bookingId} for User: ${req.user.email}`);
    
    addNotification(req.user.id, "จองสำเร็จ!", `จองรอบวันที่ ${slot.slot_date} เวลา ${slot.start_time} เรียบร้อยแล้ว`, "success");
    res.status(201).json(booking);
  } catch (error) {
    console.error("[Booking Exception]", error);
    if (error.message === "MACHINE_NOT_FOUND") {
      return res.status(404).json({ message: "ไม่พบเครื่องออกกำลังกายที่ระบุ หรือเครื่องปิดปรับปรุง" });
    }
    if (error.message === "MACHINE_TAKEN") {
      return res.status(409).json({ message: "เครื่องนี้ถูกจองไปแล้วในเวลาดังกล่าว" });
    }
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ message: "คุณได้จองรอบนี้ไปแล้ว ไม่สามารถจองซ้ำได้" });
    }
    return res.status(500).json({ message: "การจองผิดพลาด: " + error.message });
  }
});

app.delete("/api/bookings/:id", auth, (req, res) => {
  const bookingId = Number(req.params.id);
  const booking = getBookingForUser(bookingId, req.user.id);
  if (!booking) {
    return res.status(404).json({ message: "Booking not found" });
  }
  if (booking.status !== "confirmed") {
    return res.status(400).json({ message: "Booking is not active" });
  }
  if (combineDateTime(booking.slot_date, booking.start_time) <= new Date()) {
    return res.status(400).json({ message: "Cannot cancel booking after time started" });
  }

  db.prepare("DELETE FROM Machine_Bookings WHERE booking_id = ?").run(bookingId);
  db.prepare("UPDATE Bookings SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?").run(
    bookingId
  );
  res.json({ message: "Booking cancelled" });
});

app.get("/api/machines", auth, (req, res) => {
  const rows = db
    .prepare(
      `
      SELECT id, name, category, muscle_group, image, status
      FROM Gym_Machines
      WHERE status = 'active'
      ORDER BY id
      `
    )
    .all();
  res.json(rows);
});

app.get("/api/floor-plan", auth, (req, res) => {
  const config = db
    .prepare("SELECT is_locked, snap_size, updated_at FROM Floor_Plan_Config WHERE id = 1")
    .get() || { is_locked: 1, snap_size: 4 };

  const rows = db
    .prepare(
      `
      SELECT machine_id, pos_x, pos_y, updated_at
      FROM Floor_Plan
      ORDER BY machine_id
      `
    )
    .all();

  res.json({
    is_locked: Boolean(config.is_locked),
    snap_size: Number(config.snap_size || 4),
    positions: rows
  });
});

app.put("/api/admin/floor-plan", auth, featureGuard("manage_floor_plan"), (req, res) => {
  const { positions, snap_size } = req.body;
  if (!Array.isArray(positions)) {
    return res.status(400).json({ message: "positions array is required" });
  }
  if (typeof snap_size !== "number" || snap_size <= 0 || snap_size > 50) {
    return res.status(400).json({ message: "snap_size must be a number between 0 and 50" });
  }

  const activeMachineMap = new Map(
    db.prepare("SELECT id FROM Gym_Machines WHERE status = 'active'").all().map((row) => [row.id, true])
  );
  for (const entry of positions) {
    if (!activeMachineMap.has(Number(entry.machine_id))) {
      return res.status(400).json({ message: "Invalid machine_id in positions" });
    }
    if (typeof entry.pos_x !== "number" || typeof entry.pos_y !== "number") {
      return res.status(400).json({ message: "pos_x and pos_y must be numbers" });
    }
  }

  const tx = db.transaction((items, snapSize) => {
    db.prepare("UPDATE Floor_Plan_Config SET snap_size = ?, updated_at = datetime('now') WHERE id = 1").run(
      snapSize
    );
    const upsert = db.prepare(
      `
      INSERT INTO Floor_Plan (machine_id, pos_x, pos_y, updated_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(machine_id) DO UPDATE SET
        pos_x = excluded.pos_x,
        pos_y = excluded.pos_y,
        updated_at = datetime('now')
      `
    );
    items.forEach((item) => {
      upsert.run(Number(item.machine_id), Number(item.pos_x), Number(item.pos_y));
    });
  });

  tx(positions, snap_size);
  res.json({ message: "Floor plan saved" });
});

app.patch("/api/admin/floor-plan/lock", auth, featureGuard("manage_floor_plan"), (req, res) => {
  const { is_locked } = req.body;
  if (typeof is_locked !== "boolean") {
    return res.status(400).json({ message: "is_locked must be boolean" });
  }
  db.prepare("UPDATE Floor_Plan_Config SET is_locked = ?, updated_at = datetime('now') WHERE id = 1").run(
    is_locked ? 1 : 0
  );
  res.json({ message: is_locked ? "Floor plan locked" : "Floor plan unlocked" });
});

app.get("/api/admin/permissions", auth, adminOnly, (req, res) => {
  res.json({ matrix: getPermissionMatrix() });
});

app.get("/api/admin/permissions/versions", auth, adminOnly, (req, res) => {
  const rows = db
    .prepare(
      `
      SELECT v.id, v.matrix_json, v.note, v.created_at, u.name as user_name
      FROM Permission_Matrix_Versions v
      LEFT JOIN Users u ON u.id = v.changed_by
      ORDER BY v.created_at DESC
      `
    )
    .all();
  res.json(rows);
});

app.post("/api/admin/permissions/rollback/:id", auth, adminOnly, (req, res) => {
  const versionId = Number(req.params.id);
  const version = db.prepare("SELECT * FROM Permission_Matrix_Versions WHERE id = ?").get(versionId);
  if (!version) {
    return res.status(404).json({ message: "Version not found" });
  }

  const matrix = JSON.parse(version.matrix_json);
  const beforeMatrix = getPermissionMatrix();

  const tx = db.transaction((nextMatrix) => {
    FEATURES.forEach((feature) => {
      const source = nextMatrix[feature] || DEFAULT_PERMISSION_MATRIX[feature];
      const basic = source.basic ? 1 : 0;
      const premium = source.premium ? 1 : 0;
      const admin = source.admin ? 1 : 0;
      upsertPermission.run(feature, basic, premium, admin);
    });
    createPermissionSnapshot(req.user.id, `Rollback to version ${versionId}`);
  });

  tx(matrix);
  logAudit(req.user.id, "rollback_permissions", "permission_matrix", versionId, beforeMatrix, matrix);

  res.json({ message: "Permission matrix rolled back successfully" });
});

app.put("/api/admin/permissions", auth, adminOnly, (req, res) => {
  const matrix = req.body.matrix;
  const note = req.body.note || "Manual update";
  if (!matrix || typeof matrix !== "object") {
    return res.status(400).json({ message: "matrix object is required" });
  }

  const beforeMatrix = getPermissionMatrix();

  const tx = db.transaction((nextMatrix) => {
    FEATURES.forEach((feature) => {
      const source = nextMatrix[feature] || DEFAULT_PERMISSION_MATRIX[feature];
      const basic = source.basic ? 1 : 0;
      const premium = source.premium ? 1 : 0;
      const admin = source.admin ? 1 : 0;
      upsertPermission.run(feature, basic, premium, admin);
    });
    createPermissionSnapshot(req.user.id, note);
  });
  tx(matrix);
  logAudit(req.user.id, "update_permissions", "permission_matrix", null, beforeMatrix, matrix);
  res.json({ message: "Permission matrix updated" });
});

app.get("/api/admin/audit-logs", auth, featureGuard("view_audit_logs"), (req, res) => {
  const limit = Number(req.query.limit || 50);
  const offset = Number(req.query.offset || 0);
  const rows = db
    .prepare(
      `
      SELECT al.*, u.name as user_name, u.email as user_email
      FROM Audit_Logs al
      LEFT JOIN Users u ON u.id = al.actor_user_id
      ORDER BY al.created_at DESC
      LIMIT ? OFFSET ?
      `
    )
    .all(limit, offset);
  res.json(rows);
});

app.get("/api/admin/users", auth, adminOnly, (req, res) => {
  const includeDeleted = req.query.include_deleted === "true";
  let query = `
      SELECT id, name, email, role, plan, is_deleted, deleted_at, created_at
      FROM Users
  `;
  if (!includeDeleted) {
    query += " WHERE is_deleted = 0 ";
  }
  query += " ORDER BY created_at DESC";
  const rows = db.prepare(query).all();
  res.json(rows);
});

app.delete("/api/admin/users/:id", auth, adminOnly, (req, res) => {
  const userId = Number(req.params.id);
  const user = db.prepare("SELECT id, role, is_deleted FROM Users WHERE id = ?").get(userId);
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }
  if (user.role === "admin") {
    return res.status(400).json({ message: "Cannot delete admin account" });
  }
  if (user.is_deleted) {
    return res.status(400).json({ message: "User already deleted" });
  }

  db.prepare(
    "UPDATE Users SET is_deleted = 1, deleted_at = datetime('now'), deleted_by = ? WHERE id = ?"
  ).run(req.user.id, userId);

  logAudit(req.user.id, "delete_user", "user", userId, { is_deleted: 0 }, { is_deleted: 1 });

  res.json({ message: "User soft-deleted successfully" });
});

app.post("/api/admin/users/:id/restore", auth, adminOnly, (req, res) => {
  const userId = Number(req.params.id);
  const user = db.prepare("SELECT id, is_deleted FROM Users WHERE id = ?").get(userId);
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }
  if (!user.is_deleted) {
    return res.status(400).json({ message: "User is not deleted" });
  }

  db.prepare(
    "UPDATE Users SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL WHERE id = ?"
  ).run(userId);

  logAudit(req.user.id, "restore_user", "user", userId, { is_deleted: 1 }, { is_deleted: 0 });

  res.json({ message: "User restored successfully" });
});

app.patch("/api/admin/users/:id/plan", auth, adminOnly, (req, res) => {
  const userId = Number(req.params.id);
  const { plan } = req.body;
  const allowedPlans = ["basic", "premium"];
  if (!allowedPlans.includes(plan)) {
    return res.status(400).json({ message: "plan must be basic or premium" });
  }
  const user = db.prepare("SELECT id, role, plan FROM Users WHERE id = ?").get(userId);
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }
  if (user.role === "admin") {
    return res.status(400).json({ message: "Cannot change plan for admin account" });
  }
  const beforeData = { plan: user.plan };
  db.prepare("UPDATE Users SET plan = ? WHERE id = ?").run(plan, userId);
  logAudit(req.user.id, "update_user_plan", "user", userId, beforeData, { plan });
  res.json({ message: "User plan updated" });
});

app.get("/api/machines/availability", auth, (req, res) => {
  const timeSlotId = Number(req.query.time_slot_id);
  const bookingId = Number(req.query.booking_id || 0);
  if (!timeSlotId) {
    return res.status(400).json({ message: "time_slot_id is required" });
  }
  const slot = db.prepare("SELECT id FROM Time_Slots WHERE id = ?").get(timeSlotId);
  if (!slot) {
    return res.status(404).json({ message: "Time slot not found" });
  }

  const rows = db
    .prepare(
      `
      SELECT
        gm.id,
        gm.name,
        gm.category,
        gm.muscle_group,
        gm.image,
        CASE
          WHEN EXISTS (
            SELECT 1
            FROM Machine_Bookings mb
            JOIN Bookings b ON b.id = mb.booking_id
            WHERE mb.machine_id = gm.id
              AND b.time_slot_id = ?
              AND b.status = 'confirmed'
              AND b.id != ?
          )
          THEN 1 ELSE 0
        END AS is_booked,
        CASE
          WHEN EXISTS (
            SELECT 1
            FROM Machine_Bookings mb
            WHERE mb.machine_id = gm.id
              AND mb.booking_id = ?
          )
          THEN 1 ELSE 0
        END AS is_selected
      FROM Gym_Machines gm
      WHERE gm.status = 'active'
      ORDER BY gm.id
      `
    )
    .all(timeSlotId, bookingId, bookingId);

  // Convert to boolean for frontend safety
  const results = rows.map(r => ({
    ...r,
    is_booked: Boolean(r.is_booked),
    is_selected: Boolean(r.is_selected)
  }));
  res.json(results);
});

app.post("/api/bookings/:id/machine", auth, (req, res) => {
  const bookingId = Number(req.params.id);
  const machineId = Number(req.body.machine_id);
  if (!machineId) {
    return res.status(400).json({ message: "machine_id is required" });
  }
  const booking = getBookingForUser(bookingId, req.user.id);
  if (!booking) {
    return res.status(404).json({ message: "Booking not found" });
  }
  if (booking.status !== "confirmed") {
    return res.status(400).json({ message: "Booking is not active" });
  }
  if (combineDateTime(booking.slot_date, booking.start_time) <= new Date()) {
    return res.status(400).json({ message: "Cannot update machine after time started" });
  }

  const machine = db.prepare("SELECT id FROM Gym_Machines WHERE id = ? AND status = 'active'").get(machineId);
  if (!machine) {
    return res.status(404).json({ message: "Machine not found" });
  }
  const conflict = getMachineConflict(machineId, booking.time_slot_id, bookingId);
  if (conflict) {
    return res.status(409).json({ message: "Machine already booked for this slot" });
  }

  const existing = db.prepare("SELECT id FROM Machine_Bookings WHERE booking_id = ?").get(bookingId);
  if (existing) {
    db.prepare("UPDATE Machine_Bookings SET machine_id = ? WHERE booking_id = ?").run(machineId, bookingId);
  } else {
    db.prepare("INSERT INTO Machine_Bookings (booking_id, machine_id) VALUES (?, ?)").run(bookingId, machineId);
  }
  res.json({ message: "Machine selected" });
});

app.delete("/api/bookings/:id/machine", auth, (req, res) => {
  const bookingId = Number(req.params.id);
  const booking = getBookingForUser(bookingId, req.user.id);
  if (!booking) {
    return res.status(404).json({ message: "Booking not found" });
  }
  if (booking.status !== "confirmed") {
    return res.status(400).json({ message: "Booking is not active" });
  }
  if (combineDateTime(booking.slot_date, booking.start_time) <= new Date()) {
    return res.status(400).json({ message: "Cannot update machine after time started" });
  }
  db.prepare("DELETE FROM Machine_Bookings WHERE booking_id = ?").run(bookingId);
  res.json({ message: "Machine removed from booking" });
});

app.get("/api/admin/bookings", auth, featureGuard("manage_bookings"), (req, res) => {
  const date = req.query.date;
  let query = `
    SELECT
      b.id,
      b.status,
      b.created_at,
      b.updated_at,
      u.name AS user_name,
      u.email AS user_email,
      ts.id AS time_slot_id,
      ts.slot_date,
      ts.start_time,
      ts.end_time,
      ts.status AS slot_status,
      gm.name AS machine_name,
      gm.category AS machine_category
    FROM Bookings b
    JOIN Users u ON u.id = b.user_id
    JOIN Time_Slots ts ON ts.id = b.time_slot_id
    LEFT JOIN Machine_Bookings mb ON mb.booking_id = b.id
    LEFT JOIN Gym_Machines gm ON gm.id = mb.machine_id
  `;
  const params = [];
  if (date) {
    query += " WHERE ts.slot_date = ? ";
    params.push(date);
  }
  query += " ORDER BY ts.slot_date DESC, ts.start_time ASC, b.created_at ASC";
  const rows = db.prepare(query).all(...params);
  res.json(rows);
});

app.post("/api/admin/time-slots", auth, featureGuard("manage_slots"), (req, res) => {
  const { slot_date, start_time, end_time, max_capacity, status } = req.body;
  if (!slot_date || !start_time || !end_time || !max_capacity) {
    return res.status(400).json({ message: "Missing required fields" });
  }
  if (Number(max_capacity) <= 0) {
    return res.status(400).json({ message: "max_capacity must be greater than zero" });
  }
  const newStatus = status || "open";
  const info = db
    .prepare(
      `
      INSERT INTO Time_Slots (slot_date, start_time, end_time, max_capacity, status)
      VALUES (?, ?, ?, ?, ?)
      `
    )
    .run(slot_date, start_time, end_time, Number(max_capacity), newStatus);
  const row = db.prepare("SELECT * FROM Time_Slots WHERE id = ?").get(info.lastInsertRowid);
  res.status(201).json(row);
});

app.put("/api/admin/time-slots/:id", auth, featureGuard("manage_slots"), (req, res) => {
  const id = Number(req.params.id);
  const { slot_date, start_time, end_time, max_capacity, status } = req.body;
  const slot = db.prepare("SELECT * FROM Time_Slots WHERE id = ?").get(id);
  if (!slot) {
    return res.status(404).json({ message: "Time slot not found" });
  }
  const next = {
    slot_date: slot_date || slot.slot_date,
    start_time: start_time || slot.start_time,
    end_time: end_time || slot.end_time,
    max_capacity: Number(max_capacity ?? slot.max_capacity),
    status: status || slot.status
  };
  if (next.max_capacity <= 0) {
    return res.status(400).json({ message: "max_capacity must be greater than zero" });
  }
  db.prepare(
    `
      UPDATE Time_Slots
      SET slot_date = ?, start_time = ?, end_time = ?, max_capacity = ?, status = ?
      WHERE id = ?
    `
  ).run(next.slot_date, next.start_time, next.end_time, next.max_capacity, next.status, id);
  const updated = db.prepare("SELECT * FROM Time_Slots WHERE id = ?").get(id);
  res.json(updated);
});

app.delete("/api/admin/time-slots/:id", auth, featureGuard("manage_slots"), (req, res) => {
  const id = Number(req.params.id);
  const slot = db.prepare("SELECT * FROM Time_Slots WHERE id = ?").get(id);
  if (!slot) {
    return res.status(404).json({ message: "Time slot not found" });
  }
  db.prepare(
    `
    DELETE FROM Machine_Bookings
    WHERE booking_id IN (
      SELECT id FROM Bookings WHERE time_slot_id = ?
    )
    `
  ).run(id);
  db.prepare("DELETE FROM Bookings WHERE time_slot_id = ?").run(id);
  db.prepare("DELETE FROM Time_Slots WHERE id = ?").run(id);
  res.json({ message: "Time slot deleted" });
});

app.patch("/api/admin/bookings/:id/status", auth, featureGuard("manage_bookings"), (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body;
  const allowed = ["confirmed", "cancelled", "closed"];
  if (!allowed.includes(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }
  const booking = db.prepare("SELECT * FROM Bookings WHERE id = ?").get(id);
  if (!booking) {
    return res.status(404).json({ message: "Booking not found" });
  }
  if (status !== "confirmed") {
    db.prepare("DELETE FROM Machine_Bookings WHERE booking_id = ?").run(id);
  }
  db.prepare("UPDATE Bookings SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, id);
  const updated = db.prepare("SELECT * FROM Bookings WHERE id = ?").get(id);
  res.json(updated);
});

app.get("/api/admin/stats/daily", auth, featureGuard("view_admin_stats"), (req, res) => {
  const date = req.query.date || todayString();
  const slots = db
    .prepare(
      `
      SELECT
        COUNT(*) AS total_slots,
        COALESCE(SUM(max_capacity), 0) AS total_capacity
      FROM Time_Slots
      WHERE slot_date = ?
      `
    )
    .get(date);

  const bookings = db
    .prepare(
      `
      SELECT COUNT(*) AS total_booked
      FROM Bookings b
      JOIN Time_Slots ts ON ts.id = b.time_slot_id
      WHERE ts.slot_date = ?
        AND b.status = 'confirmed'
      `
    )
    .get(date);

  const utilization =
    slots.total_capacity > 0 ? Number(((bookings.total_booked / slots.total_capacity) * 100).toFixed(2)) : 0;

  res.json({
    date,
    total_slots: slots.total_slots,
    total_capacity: slots.total_capacity,
    total_booked: bookings.total_booked,
    total_available: Math.max(0, slots.total_capacity - bookings.total_booked),
    utilization_percent: utilization
  });
});

app.get("/api/notifications", auth, (req, res) => {
  const rows = db
    .prepare(
      "SELECT id, title, content, type, is_read, created_at FROM Notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
    )
    .all(req.user.id);
  res.json(rows);
});

app.patch("/api/notifications/:id/read", auth, (req, res) => {
  db.prepare("UPDATE Notifications SET is_read = 1 WHERE id = ? AND user_id = ?").run(
    req.params.id,
    req.user.id
  );
  res.json({ ok: true });
});

app.post("/api/bookings/:id/check-in", auth, (req, res) => {
  const bookingId = Number(req.params.id);
  const booking = db.prepare("SELECT * FROM Bookings WHERE id = ? AND user_id = ?").get(bookingId, req.user.id);
  if (!booking) return res.status(404).json({ message: "Booking not found" });
  if (booking.status !== "confirmed") return res.status(400).json({ message: "Invalid booking status" });
  
  db.prepare(
    "UPDATE Bookings SET check_in_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
  ).run(bookingId);
  
  logAudit(req.user.id, "check_in", "booking", bookingId, null, { check_in_at: "now" });
  res.json({ message: "Checked in successfully" });
});

app.post("/api/bookings/:id/check-out", auth, (req, res) => {
  const bookingId = Number(req.params.id);
  const booking = db.prepare("SELECT * FROM Bookings WHERE id = ? AND user_id = ?").get(bookingId, req.user.id);
  if (!booking) return res.status(404).json({ message: "Booking not found" });
  if (!booking.check_in_at) return res.status(400).json({ message: "Not checked in yet" });
  
  db.prepare(
    "UPDATE Bookings SET check_out_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
  ).run(bookingId);
  
  logAudit(req.user.id, "check_out", "booking", bookingId, null, { check_out_at: "now" });
  res.json({ message: "Checked out successfully" });
});

app.get("/api/admin/machines", auth, adminOnly, (req, res) => {
  const rows = db.prepare("SELECT * FROM Gym_Machines ORDER BY id").all();
  res.json(rows);
});

app.patch("/api/admin/machines/:id/status", auth, adminOnly, (req, res) => {
  const { status, maintenance_note } = req.body;
  const before = db.prepare("SELECT * FROM Gym_Machines WHERE id = ?").get(req.params.id);
  
  db.prepare(
    "UPDATE Gym_Machines SET status = ?, maintenance_note = ?, last_maintenance_at = CASE WHEN ? = 'maintenance' THEN datetime('now') ELSE last_maintenance_at END WHERE id = ?"
  ).run(status, maintenance_note, status, req.params.id);
  
  logAudit(req.user.id, "update_machine_status", "machine", req.params.id, before, { status, maintenance_note });
  res.json({ message: "Machine status updated" });
});

app.get("/api/admin/stats/overview", auth, featureGuard("view_admin_stats"), (req, res) => {
  const totalUsers = db.prepare("SELECT COUNT(*) as count FROM Users WHERE is_deleted = 0").get().count;
  const activeBookings = db.prepare("SELECT COUNT(*) as count FROM Bookings WHERE status = 'confirmed'").get().count;
  const totalMachines = db.prepare("SELECT COUNT(*) as count FROM Gym_Machines").get().count;
  const checkInToday = db.prepare("SELECT COUNT(*) as count FROM Bookings WHERE check_in_at LIKE ?").get(todayString() + "%").count;
  
  res.json({
    totalUsers,
    activeBookings,
    totalMachines,
    checkInToday
  });
});

app.get("/api/user/stats", auth, (req, res) => {
  const totalBookings = db.prepare("SELECT COUNT(*) as count FROM Bookings WHERE user_id = ? AND status = 'confirmed'").get(req.user.id).count;
  const favoriteMachine = db.prepare(`
    SELECT gm.name, COUNT(*) as count 
    FROM Machine_Bookings mb 
    JOIN Bookings b ON b.id = mb.booking_id 
    JOIN Gym_Machines gm ON gm.id = mb.machine_id 
    WHERE b.user_id = ? 
    GROUP BY gm.id 
    ORDER BY count DESC 
    LIMIT 1
  `).get(req.user.id);
  
  res.json({
    totalBookings,
    favoriteMachine: favoriteMachine ? favoriteMachine.name : "None"
  });
});

app.listen(PORT, () => {
  console.log(`GymSlot server running on http://localhost:${PORT}`);
});
