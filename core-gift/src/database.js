const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const config = require('./config');

class Database {
  constructor() {
    this.db = null;
  }

  async init() {
    return new Promise((resolve, reject) => {
      this.db = new sqlite3.Database(config.DATABASE_PATH, (err) => {
        if (err) {
          console.error('Ошибка подключения к базе данных:', err);
          reject(err);
        } else {
          console.log('Подключение к SQLite базе данных успешно');
          this.createTables().then(resolve).catch(reject);
        }
      });
    });
  }

  async createTables() {
    const queries = [
      // Таблица пользователей
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY,
        telegram_id INTEGER UNIQUE NOT NULL,
        username TEXT,
        first_name TEXT,
        last_name TEXT,
        stars_balance INTEGER DEFAULT 0,
        total_spent INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_active DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Таблица NFT
      `CREATE TABLE IF NOT EXISTS nfts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        image_path TEXT,
        price INTEGER NOT NULL,
        rarity TEXT DEFAULT 'Обычный',
        total_supply INTEGER DEFAULT 1000,
        current_supply INTEGER DEFAULT 0,
        background TEXT DEFAULT 'BLACK',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // Таблица пользовательских NFT
      `CREATE TABLE IF NOT EXISTS user_nfts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        nft_id INTEGER,
        gift_id TEXT UNIQUE,
        status TEXT DEFAULT 'Уникальный',
        purchased_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (nft_id) REFERENCES nfts (id)
      )`,
      
      // Таблица транзакций
      `CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        type TEXT NOT NULL, -- 'purchase', 'transfer', 'admin_add'
        amount INTEGER,
        nft_id INTEGER,
        from_user_id INTEGER,
        to_user_id INTEGER,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (nft_id) REFERENCES nfts (id)
      )`,
      
      // Таблица админских действий
      `CREATE TABLE IF NOT EXISTS admin_actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        admin_id INTEGER,
        target_user_id INTEGER,
        action_type TEXT, -- 'add_stars', 'remove_nft', etc.
        amount INTEGER,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`
    ];

    for (const query of queries) {
      await this.run(query);
    }

    // Добавляем NFT в базу если их нет
    await this.insertInitialNFTs();
  }

  async insertInitialNFTs() {
    const nfts = config.NFTS;
    
    for (const nft of nfts) {
      await this.run(
        `INSERT OR IGNORE INTO nfts (id, name, description, image_path, price, rarity, total_supply, background) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [nft.id, nft.name, nft.description, nft.image, nft.price, nft.rarity, nft.total_supply, nft.background]
      );
    }
  }

  async run(query, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(query, params, function(err) {
        if (err) {
          console.error('Database error:', err);
          reject(err);
        } else {
          resolve({ id: this.lastID, changes: this.changes });
        }
      });
    });
  }

  async get(query, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(query, params, (err, row) => {
        if (err) {
          console.error('Database error:', err);
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  async all(query, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(query, params, (err, rows) => {
        if (err) {
          console.error('Database error:', err);
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  // Методы для работы с пользователями
  async createUser(telegramId, userData = {}) {
    const { username, first_name, last_name } = userData;
    return await this.run(
      `INSERT OR REPLACE INTO users (telegram_id, username, first_name, last_name, last_active) 
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [telegramId, username, first_name, last_name]
    );
  }

  async getUser(telegramId) {
    return await this.get('SELECT * FROM users WHERE telegram_id = ?', [telegramId]);
  }

  async updateUserBalance(telegramId, amount) {
    return await this.run(
      'UPDATE users SET stars_balance = stars_balance + ? WHERE telegram_id = ?',
      [amount, telegramId]
    );
  }

  // Методы для работы с NFT
  async getAllNFTs() {
    return await this.all('SELECT * FROM nfts ORDER BY id');
  }

  async getUserNFTs(telegramId) {
    return await this.all(`
      SELECT un.*, n.name, n.description, n.image_path, n.rarity, n.background
      FROM user_nfts un
      JOIN nfts n ON un.nft_id = n.id
      JOIN users u ON un.user_id = u.id
      WHERE u.telegram_id = ?
      ORDER BY un.purchased_at DESC
    `, [telegramId]);
  }

  async purchaseNFT(telegramId, nftId) {
    const user = await this.getUser(telegramId);
    const nft = await this.get('SELECT * FROM nfts WHERE id = ?', [nftId]);
    
    if (!user || !nft) {
      throw new Error('Пользователь или NFT не найден');
    }

    if (user.stars_balance < nft.price) {
      throw new Error('Недостаточно звезд для покупки');
    }

    // Генерируем уникальный ID подарка
    const giftId = `#${Date.now()}`;

    // Начинаем транзакцию
    await this.run('BEGIN TRANSACTION');
    
    try {
      // Списываем звезды
      await this.run(
        'UPDATE users SET stars_balance = stars_balance - ?, total_spent = total_spent + ? WHERE telegram_id = ?',
        [nft.price, nft.price, telegramId]
      );

      // Добавляем NFT пользователю
      await this.run(
        'INSERT INTO user_nfts (user_id, nft_id, gift_id) VALUES (?, ?, ?)',
        [user.id, nftId, giftId]
      );

      // Увеличиваем текущий supply
      await this.run(
        'UPDATE nfts SET current_supply = current_supply + 1 WHERE id = ?',
        [nftId]
      );

      // Записываем транзакцию
      await this.run(
        'INSERT INTO transactions (user_id, type, amount, nft_id, description) VALUES (?, ?, ?, ?, ?)',
        [user.id, 'purchase', nft.price, nftId, `Покупка NFT: ${nft.name}`]
      );

      await this.run('COMMIT');
      return giftId;
    } catch (error) {
      await this.run('ROLLBACK');
      throw error;
    }
  }

  async transferNFT(fromTelegramId, toTelegramId, giftId) {
    const fromUser = await this.getUser(fromTelegramId);
    const toUser = await this.getUser(toTelegramId);
    
    if (!fromUser || !toUser) {
      throw new Error('Пользователь не найден');
    }

    const userNft = await this.get(`
      SELECT un.*, n.name 
      FROM user_nfts un 
      JOIN nfts n ON un.nft_id = n.id 
      WHERE un.gift_id = ? AND un.user_id = ?
    `, [giftId, fromUser.id]);

    if (!userNft) {
      throw new Error('NFT не найден или не принадлежит вам');
    }

    await this.run('BEGIN TRANSACTION');
    
    try {
      // Переводим NFT
      await this.run(
        'UPDATE user_nfts SET user_id = ? WHERE gift_id = ?',
        [toUser.id, giftId]
      );

      // Записываем транзакцию
      await this.run(
        'INSERT INTO transactions (user_id, type, nft_id, from_user_id, to_user_id, description) VALUES (?, ?, ?, ?, ?, ?)',
        [toUser.id, 'transfer', userNft.nft_id, fromUser.id, toUser.id, `Перевод NFT: ${userNft.name}`]
      );

      await this.run('COMMIT');
      return true;
    } catch (error) {
      await this.run('ROLLBACK');
      throw error;
    }
  }

  close() {
    if (this.db) {
      this.db.close();
    }
  }
}

module.exports = new Database();

