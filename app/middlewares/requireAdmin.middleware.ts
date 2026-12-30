import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

/** True when the Authorization header carries a valid admin token. */
export function isAdminToken(header: string | undefined): boolean {
  if (!header) return false;
  try {
    const decoded = jwt.verify(
      header.startsWith("Bearer") ? header.split(" ")[1] : header,
      process.env.JWT_SECRET!,
    ) as { role?: string };
    return decoded.role === "admin";
  } catch {
    return false;
  }
}

export const requireAdmin = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const token = req.headers.authorization;

  if (!token) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const decoded = jwt.verify(
      token.startsWith("Bearer") ? token.split(" ")[1] : token,
      process.env.JWT_SECRET!,
    ) as {
      role: string;
    };

    if (decoded.role !== "admin") {
      return res.status(403).json({ message: "Forbidden" });
    }

    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
};
