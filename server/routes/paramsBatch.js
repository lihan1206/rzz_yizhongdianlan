const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne } = require('../database');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.post('/export', (req, res) => {
    const { presetIds } = req.body;
    let presets;

    if (presetIds && Array.isArray(presetIds) && presetIds.length > 0) {
        const placeholders = presetIds.map(() => '?').join(',');
        presets = queryAll(
            `SELECT name, length, speed, mode, cable_spec FROM params_presets WHERE id IN (${placeholders})`,
            presetIds
        );
    } else {
        presets = queryAll('SELECT name, length, speed, mode, cable_spec FROM params_presets ORDER BY created_at DESC');
    }

    const exportData = {
        version: '1.0',
        exportTime: new Date().toISOString(),
        deviceName: '一种电缆剥线装置控制系统',
        presets: presets
    };

    res.json(exportData);
});

router.post('/import', (req, res) => {
    const { presets } = req.body;

    if (!presets || !Array.isArray(presets) || presets.length === 0) {
        return res.status(400).json({ error: '导入数据格式错误' });
    }

    const db = getDb();
    let importedCount = 0;
    let skippedCount = 0;

    for (const preset of presets) {
        if (!preset.name || preset.length === undefined || !preset.speed) {
            skippedCount++;
            continue;
        }

        const existing = queryOne('SELECT id FROM params_presets WHERE name = ?', [preset.name]);
        if (existing) {
            skippedCount++;
            continue;
        }

        db.run(
            'INSERT INTO params_presets (name, length, speed, mode, cable_spec, created_by) VALUES (?, ?, ?, ?, ?, ?)',
            [
                preset.name,
                preset.length,
                preset.speed,
                preset.mode || 'single',
                preset.cable_spec || '',
                req.user.id
            ]
        );
        importedCount++;
    }

    saveDb();

    res.json({
        message: '导入完成',
        imported: importedCount,
        skipped: skippedCount
    });
});

router.post('/batch', (req, res) => {
    const { presets } = req.body;

    if (!presets || !Array.isArray(presets) || presets.length === 0) {
        return res.status(400).json({ error: '批量添加数据格式错误' });
    }

    const db = getDb();
    let addedCount = 0;

    for (const preset of presets) {
        if (!preset.name || preset.length === undefined || !preset.speed) {
            continue;
        }

        const existing = queryOne('SELECT id FROM params_presets WHERE name = ?', [preset.name]);
        if (existing) {
            continue;
        }

        db.run(
            'INSERT INTO params_presets (name, length, speed, mode, cable_spec, created_by) VALUES (?, ?, ?, ?, ?, ?)',
            [
                preset.name,
                preset.length,
                preset.speed,
                preset.mode || 'single',
                preset.cable_spec || '',
                req.user.id
            ]
        );
        addedCount++;
    }

    saveDb();

    res.json({
        message: '批量添加完成',
        added: addedCount
    });
});

router.delete('/batch', (req, res) => {
    const { presetIds } = req.body;

    if (!presetIds || !Array.isArray(presetIds) || presetIds.length === 0) {
        return res.status(400).json({ error: '请选择要删除的预设' });
    }

    const db = getDb();
    let deletedCount = 0;

    for (const id of presetIds) {
        const preset = queryOne('SELECT name FROM params_presets WHERE id = ?', [id]);
        if (preset) {
            db.run('DELETE FROM params_presets WHERE id = ?', [id]);
            deletedCount++;
        }
    }

    saveDb();

    res.json({
        message: '批量删除完成',
        deleted: deletedCount
    });
});

router.get('/templates', (req, res) => {
    const templates = [
        { name: 'BV线标准剥线', length: 50, speed: 'medium', mode: 'single', cable_spec: 'BV 2.5' },
        { name: 'BVR软线剥线', length: 40, speed: 'high', mode: 'single', cable_spec: 'BVR 2.5' },
        { name: 'YJV电缆单层', length: 80, speed: 'low', mode: 'single', cable_spec: 'YJV 3x4' },
        { name: 'YJV电缆双层', length: 100, speed: 'low', mode: 'double', cable_spec: 'YJV 3x6' },
        { name: 'RVV电源线', length: 30, speed: 'medium', mode: 'single', cable_spec: 'RVV 2x1.5' },
        { name: 'RVVP屏蔽线', length: 25, speed: 'medium', mode: 'single', cable_spec: 'RVVP 2x1.0' }
    ];
    res.json(templates);
});

module.exports = router;