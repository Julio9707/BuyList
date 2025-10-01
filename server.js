// server.js (使用 JSON 檔案作為儲存，支援所有功能)

const express = require('express');
const bodyParser = require('body-parser');
const fs = require('fs/promises'); 
const path = require('path');
const config = require('./config'); // <-- 關鍵步驟 1: 確保已成功導入 config

const app = express(); // 初始化 Express 應用程式

// 設定端口：優先使用環境變數 PORT，否則使用 config.port (從 config.js 讀取 8080)
const port = process.env.PORT || config.port; // <-- 關鍵步驟 2: 確保使用 config.port
const DATA_FILE = path.join(__dirname, config.dataFilePath); 

let nextId = 100; 

// 啟用 CORS 和 JSON 解析
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
    res.header("Access-Control-Allow-Methods", "GET, POST, DELETE, PATCH, OPTIONS"); 
    next();
});
app.use(bodyParser.json());
app.use(express.static('public')); // 托管前端靜態檔案


// =================================================================
// 檔案操作函式 (持久化儲存)
// =================================================================

/**
 * 讀取 data.json 檔案中的所有使用者資料，並更新 nextId
 */
async function loadUserLists() {
    try {
        const data = await fs.readFile(DATA_FILE, 'utf8');
        const lists = JSON.parse(data);
        
        let maxId = 0;
        for (const username in lists) {
            lists[username].forEach(item => {
                if (item.id > maxId) maxId = item.id;
            });
        }
        nextId = maxId + 1;
        if (nextId < 100) nextId = 100; 
        
        return lists;
    } catch (error) {
        if (error.code === 'ENOENT') {
            await fs.writeFile(DATA_FILE, JSON.stringify({}), 'utf8');
            return {};
        }
        console.error("讀取或解析 JSON 檔案失敗:", error);
        return {};
    }
}

/**
 * 將整個使用者清單物件寫入 data.json 檔案
 */
async function saveUserLists(lists) {
    try {
        await fs.writeFile(DATA_FILE, JSON.stringify(lists, null, 2), 'utf8');
    } catch (error) {
        console.error("寫入 JSON 檔案失敗:", error);
        throw new Error("無法儲存資料到檔案。");
    }
}


// =================================================================
// API 路由
// =================================================================

// 1. 取得使用者的清單 (GET)
app.get('/api/list', async (req, res) => {
    const { username } = req.query;
    if (!username) {
        return res.status(400).json({ error: '請提供使用者名稱 (username)' });
    }

    try {
        const allLists = await loadUserLists();
        const userList = allLists[username] || []; 
        res.json(userList);
    } catch (error) {
        res.status(500).json({ error: '伺服器錯誤：無法讀取清單。' });
    }
});

// 2. 新增清單項目 (POST)
app.post('/api/list', async (req, res) => {
    const { username, name } = req.body;
    
    if (!username || !name) {
        return res.status(400).json({ error: '請提供使用者名稱和項目名稱' });
    }

    try {
        const allLists = await loadUserLists();
        const userList = allLists[username] || [];
        
        const newItem = {
            id: nextId++, 
            name: name,
            isPurchased: false 
        };
        
        userList.push(newItem);
        allLists[username] = userList; 
        
        await saveUserLists(allLists);
        
        res.status(201).json(newItem);
    } catch (error) {
        res.status(500).json({ error: '伺服器錯誤：無法新增項目。' });
    }
});

// 3. 更新購買狀態 (PATCH)
app.patch('/api/list/:id', async (req, res) => {
    const itemId = parseInt(req.params.id);
    const { username, isPurchased } = req.body; 

    if (!username || typeof isPurchased !== 'boolean') {
        return res.status(400).json({ error: '請提供使用者名稱和有效的購買狀態 (isPurchased)' });
    }

    try {
        const allLists = await loadUserLists();
        const userList = allLists[username] || [];

        const itemToUpdate = userList.find(item => item.id === itemId);

        if (itemToUpdate) {
            itemToUpdate.isPurchased = isPurchased; 
            await saveUserLists(allLists); 
            res.status(200).json(itemToUpdate);
        } else {
            res.status(404).json({ error: '找不到該項目' });
        }
    } catch (error) {
        res.status(500).json({ error: '伺服器錯誤：無法更新項目狀態。' });
    }
});


// 4. 刪除清單項目 (DELETE)
app.delete('/api/list/:id', async (req, res) => {
    const itemId = parseInt(req.params.id);
    const { username } = req.body;
    
    if (!username) {
        return res.status(400).json({ error: '請提供使用者名稱' });
    }

    try {
        const allLists = await loadUserLists();
        const userList = allLists[username] || [];
        
        const initialLength = userList.length;
        
        const updatedList = userList.filter(item => item.id !== itemId);
        
        allLists[username] = updatedList;

        if (updatedList.length < initialLength) {
            await saveUserLists(allLists); 
            res.status(204).send();
        } else {
            res.status(404).json({ error: '找不到該項目' });
        }

    } catch (error) {
        res.status(500).json({ error: '伺服器錯誤：無法刪除項目。' });
    }
});


// 啟動伺服器
app.listen(port, () => {
    // 輸出現在使用的端口
    console.log(`伺服器已啟動: http://localhost:${port}`); 
    console.log(`資料將儲存於: ${DATA_FILE}`);
});
