// Локальный запуск для разработки: PGlite в ./data, тестовый вход и тестовые покупки.
process.env.DEV_AUTH = process.env.DEV_AUTH || '1';
process.env.DEV_PAYMENTS = process.env.DEV_PAYMENTS || '1';
require('../server').start();
