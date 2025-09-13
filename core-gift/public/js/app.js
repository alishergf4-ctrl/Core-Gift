// Глобальные переменные
let currentUser = null;
let currentNFTs = [];
let selectedNFT = null;
let selectedGift = null;

// Инициализация Telegram Web App
const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();

// Настройка темы
tg.setHeaderColor('#1a1a2e');
tg.setBackgroundColor('#1a1a2e');

// Получение данных пользователя из Telegram
const telegramUser = tg.initDataUnsafe?.user;
const telegramId = telegramUser?.id || 123456789; // Fallback для тестирования

// Инициализация приложения
document.addEventListener('DOMContentLoaded', async () => {
    await initApp();
    startCountdown();
});

// Инициализация приложения
async function initApp() {
    try {
        // Загружаем данные пользователя
        await loadUserData();
        
        // Загружаем NFT
        await loadNFTs();
        
        // Обновляем интерфейс
        updateUI();
        
        // Показываем маркет (временно скрыт)
        setTimeout(() => {
            document.getElementById('marketStatus').style.display = 'block';
            document.getElementById('nftGrid').style.display = 'none';
        }, 1000);
        
    } catch (error) {
        console.error('Ошибка инициализации:', error);
        showNotification('Ошибка загрузки данных', 'error');
    }
}

// Загрузка данных пользователя
async function loadUserData() {
    try {
        const response = await fetch(`/api/user/${telegramId}`);
        if (response.ok) {
            const data = await response.json();
            currentUser = data.user;
            currentUser.nfts = data.nfts || [];
        } else {
            // Создаем нового пользователя
            currentUser = {
                telegram_id: telegramId,
                username: telegramUser?.username || 'user',
                first_name: telegramUser?.first_name || 'User',
                stars_balance: 0,
                total_spent: 0,
                nfts: []
            };
        }
    } catch (error) {
        console.error('Ошибка загрузки пользователя:', error);
        throw error;
    }
}

// Загрузка NFT
async function loadNFTs() {
    try {
        const response = await fetch('/api/nfts');
        if (response.ok) {
            currentNFTs = await response.json();
        }
    } catch (error) {
        console.error('Ошибка загрузки NFT:', error);
        throw error;
    }
}

// Обновление интерфейса
function updateUI() {
    // Обновляем баланс
    document.getElementById('starsBalance').textContent = currentUser.stars_balance || 0;
    
    // Обновляем информацию о пользователе
    const username = currentUser.username ? `@${currentUser.username}` : currentUser.first_name;
    document.getElementById('userName').textContent = username;
    document.getElementById('userAvatar').textContent = (currentUser.first_name || 'U')[0].toUpperCase();
    
    // Обновляем профиль
    document.getElementById('profileName').textContent = username;
    document.getElementById('profileId').textContent = currentUser.telegram_id;
    document.getElementById('profileAvatar').textContent = (currentUser.first_name || 'U')[0].toUpperCase();
    document.getElementById('purchasedCount').textContent = currentUser.nfts?.length || 0;
    document.getElementById('totalSpent').textContent = currentUser.total_spent || 0;
    
    // Обновляем NFT в маркете
    renderNFTGrid();
    
    // Обновляем подарки пользователя
    renderUserGifts();
}

// Отрисовка NFT в маркете
function renderNFTGrid() {
    const grid = document.getElementById('nftGrid');
    grid.innerHTML = '';
    
    currentNFTs.forEach(nft => {
        const card = document.createElement('div');
        card.className = 'nft-card';
        card.onclick = () => showPurchaseModal(nft);
        
        card.innerHTML = `
            <div class="nft-image">
                <img src="${nft.image_path}" alt="${nft.name}">
                <div class="rarity-badge">${nft.rarity}</div>
                <div class="nft-count">1</div>
            </div>
            <div class="nft-name">${nft.name}</div>
            <div class="nft-supply">${nft.current_supply || 0}/${nft.total_supply} штук</div>
            <div class="nft-price">
                <span class="star-icon">⭐</span>
                <span>${nft.price}</span>
            </div>
        `;
        
        grid.appendChild(card);
    });
}

// Отрисовка подарков пользователя
function renderUserGifts() {
    const grid = document.getElementById('giftsGrid');
    grid.innerHTML = '';
    
    if (!currentUser.nfts || currentUser.nfts.length === 0) {
        grid.innerHTML = '<p style="text-align: center; color: #888; grid-column: 1/-1;">У вас пока нет подарков</p>';
        return;
    }
    
    currentUser.nfts.forEach(gift => {
        const item = document.createElement('div');
        item.className = 'gift-item';
        item.onclick = () => showNFTModal(gift);
        
        item.innerHTML = `
            <img src="${gift.image_path}" alt="${gift.name}">
            <div class="name">${gift.name}</div>
            <div class="id">${gift.gift_id}</div>
        `;
        
        grid.appendChild(item);
    });
}

// Переключение страниц
function showPage(pageName) {
    // Скрываем все страницы
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });
    
    // Убираем активный класс с навигации
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Показываем нужную страницу
    document.getElementById(pageName + 'Page').classList.add('active');
    
    // Активируем соответствующую кнопку навигации
    event.target.closest('.nav-item').classList.add('active');
}

// Обратный отсчет для маркета
function startCountdown() {
    // Устанавливаем дату открытия маркета (через 26 дней от текущей даты)
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + 26);
    targetDate.setHours(21, 53, 47, 0);
    
    function updateCountdown() {
        const now = new Date().getTime();
        const distance = targetDate.getTime() - now;
        
        if (distance < 0) {
            // Маркет открыт
            document.getElementById('marketStatus').style.display = 'none';
            document.getElementById('nftGrid').style.display = 'grid';
            return;
        }
        
        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);
        
        document.getElementById('days').textContent = days;
        document.getElementById('hours').textContent = hours;
        document.getElementById('minutes').textContent = minutes;
        document.getElementById('seconds').textContent = seconds;
    }
    
    updateCountdown();
    setInterval(updateCountdown, 1000);
}

// Модальные окна
function showModal(modalId) {
    document.getElementById(modalId).classList.add('active');
    tg.disableClosingConfirmation();
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

// Модальное окно пополнения
function showTopUpModal() {
    showModal('topUpModal');
}

function topUpStars() {
    const amount = document.getElementById('starsAmount').value;
    if (!amount || amount <= 0) {
        showNotification('Введите корректное количество звезд', 'error');
        return;
    }
    
    closeModal('topUpModal');
    showNotification(`Для пополнения на ${amount} ⭐ обратитесь к @Glowzitru`, 'info');
    document.getElementById('starsAmount').value = '';
}

// Модальное окно покупки NFT
function showPurchaseModal(nft) {
    selectedNFT = nft;
    
    document.getElementById('purchaseNftImage').src = nft.image_path;
    document.getElementById('purchaseNftName').textContent = nft.name;
    document.getElementById('purchaseNftPrice').textContent = nft.price;
    
    showModal('purchaseModal');
}

async function confirmPurchase() {
    if (!selectedNFT) return;
    
    if (currentUser.stars_balance < selectedNFT.price) {
        showNotification('Недостаточно звезд для покупки', 'error');
        return;
    }
    
    try {
        const response = await fetch('/api/purchase', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                telegramId: telegramId,
                nftId: selectedNFT.id
            })
        });
        
        const result = await response.json();
        
        if (response.ok) {
            showNotification('NFT успешно приобретен!', 'success');
            closeModal('purchaseModal');
            
            // Обновляем данные пользователя
            await loadUserData();
            updateUI();
            
            // Показываем купленный NFT
            const purchasedGift = currentUser.nfts.find(gift => gift.gift_id === result.giftId);
            if (purchasedGift) {
                setTimeout(() => showNFTModal(purchasedGift), 500);
            }
        } else {
            showNotification(result.error || 'Ошибка покупки', 'error');
        }
    } catch (error) {
        console.error('Ошибка покупки:', error);
        showNotification('Ошибка соединения', 'error');
    }
}

// Модальное окно NFT
function showNFTModal(gift) {
    selectedGift = gift;
    
    document.getElementById('modalNftImage').src = gift.image_path;
    document.getElementById('modalNftName').textContent = gift.name;
    document.getElementById('modalNftCount').textContent = '1';
    document.getElementById('modalGiftId').textContent = gift.gift_id;
    document.getElementById('modalOwner').textContent = currentUser.username ? `@${currentUser.username}` : currentUser.first_name;
    document.getElementById('modalModel').textContent = gift.name;
    document.getElementById('modalBackground').textContent = gift.background || 'BLACK';
    document.getElementById('modalStatus').textContent = gift.status || 'Уникальный';
    
    showModal('nftModal');
}

// Модальное окно передачи
function showTransferModal() {
    closeModal('nftModal');
    showModal('transferModal');
}

async function transferNFT() {
    const recipientId = document.getElementById('recipientId').value;
    
    if (!recipientId || !selectedGift) {
        showNotification('Введите корректный Telegram ID', 'error');
        return;
    }
    
    if (parseInt(recipientId) === telegramId) {
        showNotification('Нельзя передать подарок самому себе', 'error');
        return;
    }
    
    try {
        const response = await fetch('/api/transfer', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                fromTelegramId: telegramId,
                toTelegramId: parseInt(recipientId),
                giftId: selectedGift.gift_id
            })
        });
        
        const result = await response.json();
        
        if (response.ok) {
            showNotification('NFT успешно передан!', 'success');
            closeModal('transferModal');
            
            // Обновляем данные пользователя
            await loadUserData();
            updateUI();
        } else {
            showNotification(result.error || 'Ошибка передачи', 'error');
        }
    } catch (error) {
        console.error('Ошибка передачи:', error);
        showNotification('Ошибка соединения', 'error');
    }
    
    document.getElementById('recipientId').value = '';
}

// Модальное окно вывода
function showWithdrawModal() {
    closeModal('nftModal');
    showModal('withdrawModal');
}

// Копирование в буфер обмена
function copyToClipboard(elementId) {
    const element = document.getElementById(elementId);
    const text = element.textContent;
    
    if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
            showNotification('Скопировано в буфер обмена', 'success');
        });
    } else {
        // Fallback для старых браузеров
        const textArea = document.createElement('textarea');
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        showNotification('Скопировано в буфер обмена', 'success');
    }
}

// Уведомления
function showNotification(message, type = 'info') {
    // Создаем элемент уведомления
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    
    // Стили для уведомления
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: ${type === 'error' ? '#dc3545' : type === 'success' ? '#28a745' : '#007bff'};
        color: white;
        padding: 12px 20px;
        border-radius: 10px;
        z-index: 3000;
        font-weight: 500;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        animation: slideDown 0.3s ease;
    `;
    
    // Добавляем анимацию
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideDown {
            from { opacity: 0; transform: translateX(-50%) translateY(-20px); }
            to { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
    `;
    document.head.appendChild(style);
    
    document.body.appendChild(notification);
    
    // Убираем уведомление через 3 секунды
    setTimeout(() => {
        notification.style.animation = 'slideDown 0.3s ease reverse';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 3000);
    
    // Также показываем уведомление в Telegram
    if (tg.showAlert) {
        tg.showAlert(message);
    }
}

// Обработка закрытия модальных окон по клику вне их
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        const modalId = e.target.id;
        closeModal(modalId);
    }
});

// Обработка кнопки "Назад" в Telegram
tg.onEvent('backButtonClicked', () => {
    const activeModal = document.querySelector('.modal.active');
    if (activeModal) {
        closeModal(activeModal.id);
    } else {
        tg.close();
    }
});

// Показываем кнопку "Назад" когда открыто модальное окно
document.addEventListener('click', (e) => {
    if (e.target.closest('.modal.active')) {
        tg.BackButton.show();
    } else {
        tg.BackButton.hide();
    }
});

// Обработка ошибок
window.addEventListener('error', (e) => {
    console.error('JavaScript error:', e.error);
    showNotification('Произошла ошибка приложения', 'error');
});

// Обработка ошибок fetch
window.addEventListener('unhandledrejection', (e) => {
    console.error('Unhandled promise rejection:', e.reason);
    showNotification('Ошибка соединения с сервером', 'error');
});

// Для тестирования без Telegram
if (!window.Telegram?.WebApp) {
    console.warn('Telegram WebApp не найден, используется тестовый режим');
    window.Telegram = {
        WebApp: {
            ready: () => {},
            expand: () => {},
            setHeaderColor: () => {},
            setBackgroundColor: () => {},
            showAlert: (msg) => alert(msg),
            BackButton: { show: () => {}, hide: () => {} },
            onEvent: () => {},
            disableClosingConfirmation: () => {},
            close: () => {},
            initDataUnsafe: {
                user: {
                    id: 123456789,
                    username: 'testuser',
                    first_name: 'Test'
                }
            }
        }
    };
}

