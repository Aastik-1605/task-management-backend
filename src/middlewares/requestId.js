import crypto from "crypto";

const requestId = (req, res, next) => {
  req.requestId = crypto.randomUUID();

  res.setHeader("X-Request-ID", req.requestId);

  next();
};

export default requestId;