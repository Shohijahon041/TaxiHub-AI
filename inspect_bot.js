const fs = require('fs');
const path = 'src/bot/bot.service.ts';
const text = fs.readFileSync(path, 'utf8');
const start = text.indexOf("this.bot.on('message'");
const end = text.indexOf("this.logger.log('⏳ Polling boshlanmoqda...')");
console.log(text.slice(start, end));
