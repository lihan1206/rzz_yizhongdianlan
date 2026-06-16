const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const CryptoJS = require('crypto-js');

const DB_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DB_DIR, 'system.db');

let db = null;

function saveDb() {
    if (!db) return;
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
}

function hashPassword(password) {
    return CryptoJS.SHA256(password).toString();
}

function queryAll(sql, params) {
    const stmt = db.prepare(sql);
    if (params && params.length > 0) stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
        rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
}

function queryOne(sql, params) {
    const rows = queryAll(sql, params);
    return rows.length > 0 ? rows[0] : null;
}

async function initDatabase() {
    if (db) return db;

    if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
    }

    const SQL = await initSqlJs();
    const isNewDb = !fs.existsSync(DB_PATH);

    if (!isNewDb) {
        const fileBuffer = fs.readFileSync(DB_PATH);
        db = new SQL.Database(fileBuffer);
    } else {
        db = new SQL.Database();
    }

    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'operator',
        created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS params_presets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        length REAL NOT NULL,
        speed TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'single',
        cable_spec TEXT NOT NULL DEFAULT '',
        created_by INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS task_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        operator TEXT NOT NULL,
        length REAL NOT NULL,
        speed TEXT NOT NULL,
        mode TEXT NOT NULL,
        cable_spec TEXT NOT NULL DEFAULT '',
        result TEXT NOT NULL,
        duration REAL NOT NULL DEFAULT 0,
        remark TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS device_status (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        online INTEGER NOT NULL DEFAULT 1,
        work_state TEXT NOT NULL DEFAULT 'idle',
        current_task TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        username TEXT NOT NULL,
        role TEXT NOT NULL,
        expires_at TEXT NOT NULL
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS alarm_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        level TEXT NOT NULL,
        code TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL,
        operator TEXT NOT NULL DEFAULT '',
        resolved INTEGER NOT NULL DEFAULT 0,
        resolved_by TEXT NOT NULL DEFAULT '',
        resolved_at TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS maintenance_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        maintain_date TEXT NOT NULL,
        description TEXT NOT NULL,
        operator TEXT NOT NULL,
        result TEXT NOT NULL DEFAULT '',
        next_date TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS system_settings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT UNIQUE NOT NULL,
        value TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        updated_by TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS setting_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        target_key TEXT NOT NULL,
        old_value TEXT NOT NULL DEFAULT '',
        new_value TEXT NOT NULL DEFAULT '',
        operator TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS calibration_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        test_length REAL NOT NULL,
        actual_length REAL NOT NULL,
        error REAL NOT NULL,
        operator TEXT NOT NULL,
        remark TEXT NOT NULL DEFAULT '',
        test_date TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )`);

    const statusRow = queryOne("SELECT COUNT(*) as cnt FROM device_status");
    if (!statusRow || statusRow.cnt === 0) {
        db.run("INSERT INTO device_status (id, online, work_state) VALUES (1, 1, 'idle')");
    }

    const userCount = queryOne("SELECT COUNT(*) as cnt FROM users");
    if (!userCount || userCount.cnt === 0) {
        seedUsers();
        seedPresets();
        seedRecords();
        seedAlarms();
        seedMaintenance();
        seedSettings();
        seedCalibration();
    }

    saveDb();
    return db;
}

function seedUsers() {
    const users = [
        ['admin', hashPassword('admin123'), 'admin', '2026-05-20 08:00:00'],
        ['zhangwei', hashPassword('zw123456'), 'operator', '2026-05-20 09:15:00'],
        ['lina', hashPassword('ln123456'), 'operator', '2026-05-21 10:30:00'],
        ['wangqiang', hashPassword('wq123456'), 'operator', '2026-05-22 14:00:00'],
        ['zhaoyan', hashPassword('zy123456'), 'operator', '2026-05-23 08:45:00']
    ];
    users.forEach(u => {
        db.run('INSERT INTO users (username, password, role, created_at) VALUES (?, ?, ?, ?)', u);
    });
}

function seedPresets() {
    const presets = [
        ['BV线常规剥线', 50, 'medium', 'single', 'BV 2.5', 1, '2026-05-20 10:00:00'],
        ['BVR线短剥', 30, 'high', 'single', 'BVR 2.5', 1, '2026-05-20 10:05:00'],
        ['电缆双层剥线', 100, 'low', 'double', 'YJV 3x4', 1, '2026-05-20 10:10:00'],
        ['控制线精剥', 20, 'medium', 'single', 'RVVP 2x1.0', 2, '2026-05-21 09:00:00'],
        ['动力电缆长剥', 200, 'low', 'double', 'YJV 3x6', 2, '2026-05-21 09:10:00'],
        ['BV线快速剥线', 40, 'high', 'single', 'BV 4', 3, '2026-05-22 08:30:00'],
        ['软线标准剥线', 60, 'medium', 'single', 'BVR 4', 3, '2026-05-22 08:35:00']
    ];
    presets.forEach(p => {
        db.run('INSERT INTO params_presets (name, length, speed, mode, cable_spec, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', p);
    });
}

function seedRecords() {
    const records = [
        ['zhangwei', 50, 'medium', 'single', 'BV 2.5', 'success', 0.5, '', '2026-05-25 08:12:33'],
        ['zhangwei', 30, 'high', 'single', 'BVR 2.5', 'success', 0.3, '', '2026-05-25 08:25:10'],
        ['lina', 100, 'low', 'double', 'YJV 3x4', 'success', 2, '', '2026-05-25 09:05:42'],
        ['wangqiang', 20, 'medium', 'single', 'RVVP 2x1.0', 'success', 0.2, '', '2026-05-25 09:30:18'],
        ['zhaoyan', 200, 'low', 'double', 'YJV 3x6', 'interrupted', 0, '设备异常中断', '2026-05-25 10:15:07'],
        ['zhangwei', 50, 'medium', 'single', 'BV 2.5', 'success', 0.5, '', '2026-05-25 11:00:55'],
        ['lina', 60, 'medium', 'single', 'BVR 4', 'success', 0.6, '', '2026-05-25 13:20:30'],
        ['wangqiang', 40, 'high', 'single', 'BV 4', 'success', 0.27, '', '2026-05-25 14:10:22'],
        ['zhaoyan', 100, 'low', 'double', 'YJV 3x4', 'success', 2, '', '2026-05-25 15:05:48'],
        ['zhangwei', 30, 'high', 'single', 'BVR 2.5', 'failed', 0, '线缆卡住', '2026-05-25 16:30:11'],
        ['lina', 50, 'medium', 'single', 'BV 2.5', 'success', 0.5, '', '2026-05-26 08:10:05'],
        ['zhangwei', 200, 'low', 'double', 'YJV 3x6', 'success', 4, '', '2026-05-26 08:35:20'],
        ['wangqiang', 20, 'medium', 'single', 'RVVP 2x1.0', 'success', 0.2, '', '2026-05-26 09:12:44'],
        ['zhaoyan', 60, 'medium', 'single', 'BVR 4', 'success', 0.6, '', '2026-05-26 09:45:33'],
        ['lina', 40, 'high', 'single', 'BV 4', 'interrupted', 0, '操作员手动停止', '2026-05-26 10:20:18'],
        ['zhangwei', 100, 'low', 'double', 'YJV 3x4', 'success', 2, '', '2026-05-26 11:05:50'],
        ['wangqiang', 50, 'medium', 'single', 'BV 2.5', 'success', 0.5, '', '2026-05-26 13:30:15'],
        ['zhaoyan', 30, 'high', 'single', 'BVR 2.5', 'success', 0.3, '', '2026-05-26 14:10:28'],
        ['lina', 200, 'low', 'double', 'YJV 3x6', 'success', 4, '', '2026-05-26 15:25:40'],
        ['zhangwei', 20, 'medium', 'single', 'RVVP 2x1.0', 'success', 0.2, '', '2026-05-26 16:00:07'],
        ['wangqiang', 100, 'low', 'double', 'YJV 3x4', 'failed', 0, '剥线刀片磨损', '2026-05-27 08:15:33'],
        ['zhaoyan', 50, 'medium', 'single', 'BV 2.5', 'success', 0.5, '', '2026-05-27 08:40:12'],
        ['zhangwei', 60, 'medium', 'single', 'BVR 4', 'success', 0.6, '', '2026-05-27 09:05:45'],
        ['lina', 40, 'high', 'single', 'BV 4', 'success', 0.27, '', '2026-05-27 09:30:20'],
        ['wangqiang', 30, 'high', 'single', 'BVR 2.5', 'success', 0.3, '', '2026-05-27 10:15:08']
    ];
    records.forEach(r => {
        db.run('INSERT INTO task_records (operator, length, speed, mode, cable_spec, result, duration, remark, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', r);
    });
}

function seedAlarms() {
    const alarms = [
        ['warning', 'E001', '设备运行温度偏高', 'system', 0, '', '', '2026-05-25 09:00:00'],
        ['info', 'E002', '设备已完成日常自检', 'system', 1, 'admin', '2026-05-25 09:01:00', '2026-05-25 09:01:05'],
        ['critical', 'E003', '线缆卡住故障', 'zhangwei', 1, 'admin', '2026-05-25 16:30:15', '2026-05-25 16:32:00'],
        ['warning', 'E004', '剥线刀片磨损提醒', 'system', 0, '', '', '2026-05-26 10:00:00'],
        ['info', 'E005', '参数配置已更新', 'lina', 1, 'lina', '2026-05-26 14:15:00', '2026-05-26 14:15:10'],
        ['critical', 'E006', '紧急停止触发', 'zhaoyan', 1, 'admin', '2026-05-26 10:20:22', '2026-05-26 10:21:00'],
        ['warning', 'E007', '设备连续运行超过8小时', 'system', 0, '', '', '2026-05-27 08:00:00']
    ];
    alarms.forEach(a => {
        db.run('INSERT INTO alarm_logs (level, code, message, operator, resolved, resolved_by, resolved_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', a);
    });
}

function seedMaintenance() {
    const records = [
        ['daily', '2026-05-20', '设备日常清洁和润滑', 'admin', '正常', '2026-05-27'],
        ['weekly', '2026-05-21', '剥线刀片检查和调整', 'zhangwei', '刀片需要更换', '2026-05-28'],
        ['monthly', '2026-05-15', '设备全面检修', 'admin', '发现2处隐患已处理', '2026-06-15'],
        ['repair', '2026-05-25', '线缆输送机构维修', 'wangqiang', '已完成维修', ''],
        ['calibration', '2026-05-22', '剥线长度校准', 'lina', '校准合格', '2026-07-22']
    ];
    records.forEach(r => {
        db.run('INSERT INTO maintenance_records (type, maintain_date, description, operator, result, next_date) VALUES (?, ?, ?, ?, ?, ?)', r);
    });
}

function seedSettings() {
    const settings = [
        ['max_length', '500', '剥线长度上限(mm)', 'admin'],
        ['default_speed', 'medium', '默认剥线速度', 'admin'],
        ['session_timeout', '8', '会话超时时间(小时)', 'admin'],
        ['alarm_enabled', 'true', '启用报警功能', 'admin'],
        ['device_name', '剥线装置1号', '设备名称', 'admin'],
        ['calib_length_offset', '0', '剥线长度校准偏移量(mm)', 'admin'],
        ['calib_speed_offset', '0', '剥线速度校准偏移量', 'admin']
    ];
    settings.forEach(s => {
        db.run('INSERT INTO system_settings (key, value, description, updated_by) VALUES (?, ?, ?, ?)', s);
    });
}

function seedCalibration() {
    const records = [
        [50, 50.2, 0.2, 'admin', '首次校准', '2026-05-15 09:00:00'],
        [100, 99.8, -0.2, 'zhangwei', '日常校准', '2026-05-18 10:30:00'],
        [80, 80.1, 0.1, 'lina', '更换刀片后校准', '2026-05-20 14:15:00'],
        [150, 149.7, -0.3, 'admin', '月度校准', '2026-05-25 08:45:00']
    ];
    records.forEach(r => {
        db.run('INSERT INTO calibration_records (test_length, actual_length, error, operator, remark, test_date) VALUES (?, ?, ?, ?, ?, ?)', r);
    });
}

function getDb() {
    return db;
}

function getLastInsertId(table) {
    const rows = queryAll('SELECT MAX(id) as id FROM ' + table);
    if (rows.length > 0 && rows[0].id !== null) {
        return rows[0].id;
    }
    return 0;
}

module.exports = { initDatabase, getDb, saveDb, hashPassword, queryAll, queryOne, getLastInsertId };
