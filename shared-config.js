const crypto = require('crypto');
// A single process-wide key shared by modules. Set SECRET_KEY in production so it survives restarts.
const SECRET_KEY = process.env.SECRET_KEY || crypto.randomBytes(32).toString('hex');
module.exports = { SECRET_KEY };
