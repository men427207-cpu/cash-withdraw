const { getTokenFromRequest, verifySessionToken } = require('../lib/authToken');

function requireAuth(req, res, next) {
  const token = getTokenFromRequest(req);

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const session = verifySessionToken(token);

  if (!session) {
    return res.status(401).json({ error: 'Session has expired or is invalid' });
  }

  req.auth = session;
  req.user = {
    id: Number(session.sub),
    name: session.name,
  };
  req.sessionToken = token;

  return next();
}

module.exports = requireAuth;
