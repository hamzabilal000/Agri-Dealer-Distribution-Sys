const User = require('../models/User');

// Makes the first login only when there are no users at all. Checking for the name "admin"
// brought back the first login on every restart after the owner had changed the username.
// There is no default password: this code is public, so anyone could read it.
const seedAdmin = async () => {
  try {
    if (await User.exists({})) return;
    const { ADMIN_USERNAME, ADMIN_PASSWORD } = process.env;
    if (!ADMIN_PASSWORD) {
      console.error('❌ No users yet. Set ADMIN_USERNAME and ADMIN_PASSWORD, then restart.');
      return;
    }
    const username = ADMIN_USERNAME || 'admin';
    await User.create({ username, password: ADMIN_PASSWORD, fullName: 'GreenVault Admin', role: 'admin' });
    console.log(`✅ First user created (${username})`);
  } catch (error) {
    console.error('Error seeding admin:', error.message);
  }
};

module.exports = { seedAdmin };
