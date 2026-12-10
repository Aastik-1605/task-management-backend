import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import AppError from '../utils/AppError.js';

const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if(!authHeader){
    throw new AppError("Authentication required", 401);
  }

  const [scheme, token] = authHeader.split(" ");

  if(scheme !== 'Bearer' || !token){
    throw new AppError("Invalid authorization header", 401);
  }

  try {
    const decoded = jwt.verify(
      token, 
      env.JWT_ACCESS_SECRET,
      {
        algorithms: ["HS256"],
      }
    );

    req.user = {
      userId: decoded.sub,
      role: decoded.role,
    };

    next();

  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError("Invalid or expired access token", 401);
  }
};

export default authenticate;
