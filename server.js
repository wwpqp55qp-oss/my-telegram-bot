const { default: makeWASocket, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const express = require('express');
const TelegramBot = require('node-telegram-bot-api');

const app = express();
app.use(express.json());

// --- الإعدادات وبياناتك الشخصية ---
const BOT_TOKEN = "8113895476:AAFs7z3vBLklVsvjkb2n7JJrHLYR-54reWQ";
const OWNER_ID = 6897059058;
const CHANNEL_USERNAME = "@qaevnn"; // تأكد أن البوت مرفوع مشرف في هذه القناة

const bot = new TelegramBot(BOT_TOKEN, { polling: true });
const userState = {};

// دالة التحقق من الاشتراك في القناة
async function checkSubscription(userId) {
    if (userId === OWNER_ID) return true;
    try {
        const chatMember = await bot.getChatMember(CHANNEL_USERNAME, userId);
        return ['member', 'administrator', 'creator'].includes(chatMember.status);
    } catch (error) {
        return false;
    }
}

// دالة توليد كود الواتساب
async function getPairingCode(phone) {
    try {
        const cleanPhone = phone.replace(/[^0-9]/g, '');
        const { state } = await useMultiFileAuthState(`session_${cleanPhone}`);
        const sock = makeWASocket({
            auth: state,
            printQRInTerminal: false
        });

        if (!sock.authState.creds.registered) {
            await new Promise(resolve => setTimeout(resolve, 4000)); // انتظار تهيئة الاتصال
            const code = await sock.requestPairingCode(cleanPhone);
            return { success: true, code: code };
        } else {
            return { success: false, error: 'الحساب مرتبط بالفعل!' };
        }
    } catch (err) {
        return { success: false, error: err.message };
    }
}

// أمر البداية /start
bot.onText(/\/start/, async (msg) => {
    const chatId = msg.chat.id;
    const isSubscribed = await checkSubscription(chatId);

    if (!isSubscribed) {
        bot.sendMessage(chatId, "⚠️ عذراً يا صديقي! يجب عليك الاشتراك في قناة البوت أولاً للوصول إلى اللوحة.", {
            reply_markup: {
                inline_keyboard: [
                    [{ text: "📢 اشترك في القناة أولاً", url: `https://t.me/${CHANNEL_USERNAME.replace('@','')}` }],
                    [{ text: "✅ تم الاشتراك، اضغط للتأكيد", callback_data: "check_sub" }]
                ]
            }
        });
    } else {
        sendMainMenu(chatId);
    }
});

// إرسال القائمة الرئيسية
function sendMainMenu(chatId) {
    const text = `👑 *مرحباً بك في لوحة تحكم المساعد السري للواتساب!*\n\n` +
                 `**المميزات النشطة عند الربط:**\n` +
                 `🔄 كشف ومراقبة الرسائل المعدلة فوراً.\n` +
                 `🗑️ منع حذف الرسائل وتخزينها لحمايتك.\n` +
                 `🔓 فك قفل صور وفيديوهات (العرض لمرة واحدة).\n\n` +
                 `الرجاء الضغط على الزر بالأسفل لربط رقم واتساب الخاص بك.`;

    bot.sendMessage(chatId, text, {
        parse_mode: "Markdown",
        reply_markup: {
            inline_keyboard: [
                [{ text: "📱 ربط رقم الواتساب بالبوت", callback_data: "connect_whatsapp" }],
                [{ text: "👨‍💻 مراسلة المالك", url: "https://t.me/AksarChef" }]
            ]
        }
    });
}

// معالجة الأزرار التفاعلية
bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const messageId = query.message.message_id;

    if (query.data === "check_sub") {
        const isSubscribed = await checkSubscription(query.from.id);
        if (isSubscribed) {
            bot.deleteMessage(chatId, messageId);
            sendMainMenu(chatId);
        } else {
            bot.answerCallbackQuery(query.id, { text: "❌ لم تشترك بعد!", show_alert: true });
        }
    } else if (query.data === "connect_whatsapp") {
        bot.sendMessage(chatId, "📞 أرسل رقم هاتف الواتساب الخاص بك مع رمز الدولة (مثال: +967781196215):");
        userState[chatId] = { waitingForPhone: true };
        bot.answerCallbackQuery(query.id);
    }
});

// استقبال الرسائل النصية (الرقم)
bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;

    if (text && text.startsWith('/')) return; // تجاهل الأوامر

    if (userState[chatId] && userState[chatId].waitingForPhone) {
        const phoneClean = text.replace(/\s+/g, '').replace(/-/g, '');
        userState[chatId].waitingForPhone = false;

        const loadingMsg = await bot.sendMessage(chatId, `📥 *جاري الاتصال بخوادم الواتساب وطلب كود ربط رسمي للرقم:* \`${phoneClean}\`...\n🔄 يرجى الانتظار ثوانٍ لتوليد الكود الحقيقي.`, { parse_mode: "Markdown" });

        const result = await getPairingCode(phoneClean);

        if (result.success) {
            let formattedCode = result.code;
            if (result.code.length === 8) {
                formattedCode = `${result.code.substring(0, 4)}-${result.code.substring(4)}`;
            }

            const successText = `🔑 *تم توليد كود الربط الرسمي بنجاح!*\n\n` +
                                `كود ربط الأجهزة الخاص بك هو:\n` +
                                `📎 \`${formattedCode}\`\n\n` +
                                `💡 **طريقة التفعيل:**\n` +
                                `1️⃣ افتح تطبيق الواتساب في هاتفك.\n` +
                                `2️⃣ اذهب إلى الإعدادات -> الأجهزة المرتبطة -> ربط جهاز.\n` +
                                `3️⃣ اختر 'الربط برقم الهاتف بدلاً من ذلك'.\n` +
                                `4️⃣ أدخل الكود الموضح أعلاه \`${formattedCode}\` ليتم الربط التام!`;

            bot.editMessageText(successText, { chat_id: chatId, message_id: loadingMsg.message_id, parse_mode: "Markdown" });
        } else {
            bot.editMessageText(`❌ *فشل توليد الكود!*\nالسبب: ${result.error}`, { chat_id: chatId, message_id: loadingMsg.message_id });
        }
    }
});

// تشغيل سيرفر الويب لـ Render من أجل تجاوز إغلاق الخدمة
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Bot is Running Online!'));
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));


