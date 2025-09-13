module.exports = {
  // Telegram Bot Configuration
  BOT_TOKEN: '7645029903:AAEuhNNy6DESA3OYE_1s59HMiwcl7DsluaA',
  ADMIN_ID: 7728148157,
  
  // Web App Configuration
  WEB_APP_URL: 'https://your-domain.com', // Будет обновлено при деплое
  PORT: process.env.PORT || 3000,
  
  // Database Configuration
  DATABASE_PATH: './database/core_gift.db',
  
  // NFT Configuration
  NFTS: [
    {
      id: 1,
      name: 'Статуетка',
      description: 'Редкая античная статуетка',
      image: '/images/statuetka.png',
      price: 150,
      rarity: 'Редкий',
      total_supply: 1000,
      background: 'BLACK'
    },
    {
      id: 2,
      name: 'Павел Дуров',
      description: 'Коллекционная фигурка основателя Telegram',
      image: '/images/pavel_durov.png',
      price: 100,
      rarity: 'Редкий',
      total_supply: 5000,
      background: 'GOLD'
    }
  ],
  
  // Contact for top-up
  SUPPORT_USERNAME: '@Glowzitru'
};

