const TelegramBot = require('node-telegram-bot-api');
const express = require('express');
const cors = require('cors');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const config = require('./config');
const database = require('./database');

// Инициализация бота
const bot = new TelegramBot(config.BOT_TOKEN, { polling: true });

// Инициализация Express сервера
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Инициализация базы данных
database.init().then(() => {
  console.log('База данных инициализирована');
}).catch(err => {
  console.error('Ошибка инициализации базы данных:', err);
});

// Функция для создания клавиатуры
function createMainKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: '🎮 Открыть Core Gift', web_app: { url: config.WEB_APP_URL } }]
      ]
    }
  };
}

// Функция для создания админской клавиатуры
function createAdminKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: '🎮 Открыть Core Gift', web_app: { url: config.WEB_APP_URL } }],
        [{ text: '⚙️ Админ панель', callback_data: 'admin_panel' }]
      ]
    }
  };
}

// Обработчик команды /start
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const userData = {
    username: msg.from.username,
    first_name: msg.from.first_name,
    last_name: msg.from.last_name
  };

  try {
    // Создаем или обновляем пользователя в базе данных
    await database.createUser(userId, userData);
    
    const welcomeText = `🎉 Добро пожаловать в Core Gift!

🎁 Покупайте уникальные NFT подарки
⭐ Используйте Telegram Stars для оплаты
🔄 Передавайте подарки друзьям
💎 Собирайте редкие коллекции

Нажмите кнопку ниже, чтобы открыть приложение:`;

    const keyboard = userId === config.ADMIN_ID ? createAdminKeyboard() : createMainKeyboard();
    
    await bot.sendMessage(chatId, welcomeText, keyboard);
    
  } catch (error) {
    console.error('Ошибка при обработке /start:', error);
    await bot.sendMessage(chatId, 'Произошла ошибка. Попробуйте позже.');
  }
});

// Обработчик callback запросов
bot.on('callback_query', async (callbackQuery) => {
  const message = callbackQuery.message;
  const data = callbackQuery.data;
  const userId = callbackQuery.from.id;

  try {
    if (data === 'admin_panel' && userId === config.ADMIN_ID) {
      const users = await database.all('SELECT telegram_id, username, first_name, stars_balance, created_at FROM users ORDER BY created_at DESC LIMIT 10');
      
      let adminText = '⚙️ *Админ панель*\\n\\n';
      adminText += '👥 *Последние пользователи:*\\n';
      
      for (const user of users) {
        const username = user.username ? `@${user.username}` : user.first_name || 'Без имени';
        adminText += `• ${username} (ID: ${user.telegram_id}) - ${user.stars_balance} ⭐\\n`;
      }
      
      adminText += '\\n💡 Для выдачи звезд используйте команду:\\n';
      adminText += '`/give_stars USER_ID AMOUNT`\\n';
      adminText += 'Например: `/give_stars 123456789 100`';

      await bot.editMessageText(adminText, {
        chat_id: message.chat.id,
        message_id: message.message_id,
        parse_mode: 'MarkdownV2',
        reply_markup: {
          inline_keyboard: [
            [{ text: '🔙 Назад', callback_data: 'back_to_main' }]
          ]
        }
      });
    } else if (data === 'back_to_main') {
      const welcomeText = `🎉 Добро пожаловать в Core Gift!

🎁 Покупайте уникальные NFT подарки
⭐ Используйте Telegram Stars для оплаты
🔄 Передавайте подарки друзьям
💎 Собирайте редкие коллекции

Нажмите кнопку ниже, чтобы открыть приложение:`;

      const keyboard = userId === config.ADMIN_ID ? createAdminKeyboard() : createMainKeyboard();

      await bot.editMessageText(welcomeText, {
        chat_id: message.chat.id,
        message_id: message.message_id,
        reply_markup: keyboard.reply_markup
      });
    }

    await bot.answerCallbackQuery(callbackQuery.id);
  } catch (error) {
    console.error('Ошибка при обработке callback:', error);
    await bot.answerCallbackQuery(callbackQuery.id, { text: 'Произошла ошибка' });
  }
});

// Админская команда для выдачи звезд
bot.onText(/\/give_stars (\\d+) (\\d+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const adminId = msg.from.id;
  
  if (adminId !== config.ADMIN_ID) {
    await bot.sendMessage(chatId, '❌ У вас нет прав для выполнения этой команды.');
    return;
  }

  const targetUserId = parseInt(match[1]);
  const amount = parseInt(match[2]);

  try {
    const targetUser = await database.getUser(targetUserId);
    if (!targetUser) {
      await bot.sendMessage(chatId, '❌ Пользователь не найден в базе данных.');
      return;
    }

    await database.updateUserBalance(targetUserId, amount);
    await database.run(
      'INSERT INTO admin_actions (admin_id, target_user_id, action_type, amount, description) VALUES (?, ?, ?, ?, ?)',
      [adminId, targetUserId, 'add_stars', amount, `Выдача ${amount} звезд администратором`]
    );

    const username = targetUser.username ? `@${targetUser.username}` : targetUser.first_name || 'Пользователь';
    await bot.sendMessage(chatId, `✅ Пользователю ${username} (ID: ${targetUserId}) выдано ${amount} ⭐`);
    
    // Уведомляем пользователя
    try {
      await bot.sendMessage(targetUserId, `🎉 Вам начислено ${amount} ⭐ от администрации Core Gift!`);
    } catch (error) {
      console.log('Не удалось отправить уведомление пользователю:', error.message);
    }

  } catch (error) {
    console.error('Ошибка при выдаче звезд:', error);
    await bot.sendMessage(chatId, '❌ Произошла ошибка при выдаче звезд.');
  }
});

// API маршруты для веб-приложения

// Получение информации о пользователе
app.get('/api/user/:telegramId', async (req, res) => {
  try {
    const telegramId = parseInt(req.params.telegramId);
    const user = await database.getUser(telegramId);
    
    if (!user) {
      return res.status(404).json({ error: 'Пользователь не найден' });
    }

    const userNfts = await database.getUserNFTs(telegramId);
    
    res.json({
      user: {
        telegram_id: user.telegram_id,
        username: user.username,
        first_name: user.first_name,
        stars_balance: user.stars_balance,
        total_spent: user.total_spent || 0
      },
      nfts: userNfts
    });
  } catch (error) {
    console.error('Ошибка получения пользователя:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

// Получение всех NFT для маркета
app.get('/api/nfts', async (req, res) => {
  try {
    const nfts = await database.getAllNFTs();
    res.json(nfts);
  } catch (error) {
    console.error('Ошибка получения NFT:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

// Покупка NFT
app.post('/api/purchase', async (req, res) => {
  try {
    const { telegramId, nftId } = req.body;
    
    if (!telegramId || !nftId) {
      return res.status(400).json({ error: 'Не указаны обязательные параметры' });
    }

    const giftId = await database.purchaseNFT(telegramId, nftId);
    
    res.json({ 
      success: true, 
      giftId: giftId,
      message: 'NFT успешно приобретен!' 
    });
  } catch (error) {
    console.error('Ошибка покупки NFT:', error);
    res.status(400).json({ error: error.message });
  }
});

// Перевод NFT
app.post('/api/transfer', async (req, res) => {
  try {
    const { fromTelegramId, toTelegramId, giftId } = req.body;
    
    if (!fromTelegramId || !toTelegramId || !giftId) {
      return res.status(400).json({ error: 'Не указаны обязательные параметры' });
    }

    await database.transferNFT(fromTelegramId, toTelegramId, giftId);
    
    res.json({ 
      success: true,
      message: 'NFT успешно передан!' 
    });
  } catch (error) {
    console.error('Ошибка перевода NFT:', error);
    res.status(400).json({ error: error.message });
  }
});

// Получение информации о конкретном NFT
app.get('/api/nft/:giftId', async (req, res) => {
  try {
    const giftId = req.params.giftId;
    
    const nftInfo = await database.get(`
      SELECT un.*, n.name, n.description, n.image_path, n.rarity, n.background, u.username, u.first_name
      FROM user_nfts un
      JOIN nfts n ON un.nft_id = n.id
      JOIN users u ON un.user_id = u.id
      WHERE un.gift_id = ?
    `, [giftId]);

    if (!nftInfo) {
      return res.status(404).json({ error: 'NFT не найден' });
    }

    res.json(nftInfo);
  } catch (error) {
    console.error('Ошибка получения информации о NFT:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

// Обработка ошибок бота
bot.on('error', (error) => {
  console.error('Ошибка бота:', error);
});

bot.on('polling_error', (error) => {
  console.error('Ошибка polling:', error);
});

// Запуск сервера
const PORT = config.PORT;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Core Gift сервер запущен на порту ${PORT}`);
  console.log(`🤖 Telegram бот активен`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('Получен сигнал SIGINT. Закрываем соединения...');
  database.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Получен сигнал SIGTERM. Закрываем соединения...');
  database.close();
  process.exit(0);
});

