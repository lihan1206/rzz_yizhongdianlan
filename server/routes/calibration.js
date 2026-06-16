const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne } = require('../database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/calibration', (req, res) => {
    const records = queryAll(
        'SELECT id, test_length, actual_length, error, test_date, operator, remark FROM calibration_records ORDER BY test_date DESC LIMIT 50'
    );
    res.json(records);
});

router.post('/calibration', (req, res) => {
    const { test_length, actual_length, remark } = req.body;

    if (!test_length || actual_length === undefined) {
        return res.status(400).json({ error: '请填写测试长度和实际长度' });
    }

    const error = actual_length - test_length;
    const operator = req.user.username;

    const db = getDb();
    db.run(
        'INSERT INTO calibration_records (test_length, actual_length, error, operator, remark) VALUES (?, ?, ?, ?, ?)',
        [test_length, actual_length, error, operator, remark || '']
    );
    saveDb();

    const id = queryOne('SELECT MAX(id) as id FROM calibration_records');
    res.json({ id: id ? id.id : 0, message: '校准记录已添加', error: error });
});

router.get('/calibration/latest', (req, res) => {
    const record = queryOne('SELECT * FROM calibration_records ORDER BY test_date DESC LIMIT 1');
    res.json(record || null);
});

router.delete('/calibration/:id', (req, res) => {
    const db = getDb();
    db.run('DELETE FROM calibration_records WHERE id = ?', [req.params.id]);
    saveDb();
    res.json({ message: '校准记录已删除' });
});

router.get('/adjustment', (req, res) => {
    const settings = queryAll("SELECT key, value FROM system_settings WHERE key LIKE 'calib_%'");
    const result = {};
    settings.forEach(s => { result[s.key] = s.value; });
    res.json(result);
});

router.put('/adjustment', (req, res) => {
    const { lengthOffset, speedOffset } = req.body;
    const db = getDb();

    if (lengthOffset !== undefined) {
        const existing = queryOne("SELECT id FROM system_settings WHERE key = 'calib_length_offset'");
        if (existing) {
            db.run("UPDATE system_settings SET value = ?, updated_at = datetime('now','localtime'), updated_by = ? WHERE key = 'calib_length_offset'",
                [String(lengthOffset), req.user.username]);
        } else {
            db.run("INSERT INTO system_settings (key, value, description, updated_by) VALUES ('calib_length_offset', ?, '剥线长度校准偏移量(mm)', ?)",
                [String(lengthOffset), req.user.username]);
        }
    }

    if (speedOffset !== undefined) {
        const existing = queryOne("SELECT id FROM system_settings WHERE key = 'calib_speed_offset'");
        if (existing) {
            db.run("UPDATE system_settings SET value = ?, updated_at = datetime('now','localtime'), updated_by = ? WHERE key = 'calib_speed_offset'",
                [String(speedOffset), req.user.username]);
        } else {
            db.run("INSERT INTO system_settings (key, value, description, updated_by) VALUES ('calib_speed_offset', ?, '剥线速度校准偏移量', ?)",
                [String(speedOffset), req.user.username]);
        }
    }

    saveDb();
    res.json({ message: '校准参数已更新' });
});

router.post('/reset', (req, res) => {
    const db = getDb();
    db.run("DELETE FROM calibration_records");
    saveDb();
    res.json({ message: '校准记录已清空' });
});

module.exports = router;