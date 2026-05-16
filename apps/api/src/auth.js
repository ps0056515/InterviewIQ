import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

export function hashPassword(plain) {
  return bcrypt.hashSync(plain, 10);
}

export function verifyPassword(plain, hash) {
  return bcrypt.compareSync(plain, hash);
}

export function signToken(user, secret) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email, name: user.name },
    secret,
    { expiresIn: "7d" }
  );
}

export function verifyToken(token, secret) {
  return jwt.verify(token, secret);
}

export function authMiddleware(secret) {
  return (req, res, next) => {
    const h = req.headers.authorization || "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : null;
    if (!token) return res.status(401).json({ error: "missing_token" });
    try {
      req.user = verifyToken(token, secret);
      next();
    } catch {
      return res.status(401).json({ error: "invalid_token" });
    }
  };
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "unauthorized" });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: "forbidden" });
    next();
  };
}
