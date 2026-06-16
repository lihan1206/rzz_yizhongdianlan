const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne } = require('../database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

let currentTimer = null;
let currentTaskInfo = null;

function calcDuration(length, speed) {
    const speedMap = { low: 50, medium: 100, high: 150 };
    const s = speedMap[speed] || 100;
    return Math.max(0.1, length / s);
}

router.post('/start', (req, res) => {
    const { length, speed, mode, cable_spec } = req.body;
    if (!length || !speed) {
        return res.status(400).json({ error: '请先配置剥线参数' });
    }

    if (length < 1 || length > 500) {
        return res.status(400).json({ error: '剥线长度应在1-500mm之间' });
    }

    const validSpeeds = ['low', 'medium', 'high'];
    if (!validSpeeds.includes(speed)) {
        return res.status(400).json({ error: '无效的剥线速度' });
    }

    const statusRow = queryOne('SELECT work_state FROM device_status WHERE id = 1');
    if (statusRow && statusRow.work_state === 'running') {
        return res.status(409).json({ error: '设备正在运行中' });
    }

    const db = getDb();
    db.run("UPDATE device_status SET work_state = 'running', current_task = ?, updated_at = datetime('now','localtime') WHERE id = 1",
        [length + 'mm/' + speed]);
    saveDb();

    const duration = calcDuration(length, speed);
    const taskUser = req.user.username;

    currentTaskInfo = { user: taskUser, length, speed, mode: mode || 'single', cable_spec: cable_spec || '' };

    currentTimer = setTimeout(() => {
        const stateRow = queryOne('SELECT work_state FROM device_status WHERE id = 1');
        if (!stateRow || stateRow.work_state !== 'running') {
            currentTimer = null;
            currentTaskInfo = null;
            return;
        }

        const db2 = getDb();
        db2.run("UPDATE device_status SET work_state = 'idle', current_task = '', updated_at = datetime('now','localtime') WHERE id = 1");
        db2.run('INSERT INTO task_records (operator, length, speed, mode, cable_spec, result, duration) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [currentTaskInfo.user, currentTaskInfo.length, currentTaskInfo.speed, currentTaskInfo.mode, currentTaskInfo.cable_spec, 'success', duration]);
        saveDb();

        currentTimer = null;
        currentTaskInfo = null;
    }, duration * 1000);

    res.json({
        message: '剥线操作已启动',
        estimated_duration: duration.toFixed(2)
    });
});

router.post('/stop', (req, res) => {
    const statusRow = queryOne('SELECT work_state, current_task FROM device_status WHERE id = 1');
    if (!statusRow || statusRow.work_state !== 'running') {
        return res.status(400).json({ error: '设备未在运行' });
    }

    if (currentTimer) {
        clearTimeout(currentTimer);

        if (currentTaskInfo) {
            const db = getDb();
            db.run('INSERT INTO task_records (operator, length, speed, mode, cable_spec, result, duration) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [currentTaskInfo.user, currentTaskInfo.length, currentTaskInfo.speed, currentTaskInfo.mode, currentTaskInfo.cable_spec, 'interrupted', 0]);
            saveDb();
        }

        currentTimer = null;
        currentTaskInfo = null;
    }

    const db = getDb();
    db.run("UPDATE device_status SET work_state = 'idle', current_task = '', updated_at = datetime('now','localtime') WHERE id = 1");
    saveDb();

    res.json({ message: '剥线操作已停止' });
});

router.post('/emergency', (req, res) => {
    if (currentTimer) {
        clearTimeout(currentTimer);
        currentTimer = null;
        currentTaskInfo = null;
    }

    const db = getDb();
    db.run("UPDATE device_status SET work_state = 'idle', current_task = '', updated_at = datetime('now','localtime') WHERE id = 1");
    saveDb();

    res.json({ message: '紧急停止已执行' });
});

module.exports = router;
