const prisma = require('./src/lib/prisma');

async function main() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      pin_code TEXT NOT NULL UNIQUE CHECK (length(pin_code) = 6),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await prisma.$executeRawUnsafe('DELETE FROM users');
  await prisma.$executeRawUnsafe(`
    INSERT INTO users (id, name, pin_code, created_at)
    VALUES
      (1, 'Admin User', '123456', CURRENT_TIMESTAMP),
      (2, 'Operations User', '654321', CURRENT_TIMESTAMP)
  `);

  console.log('users table created and seeded with exactly 2 users');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
