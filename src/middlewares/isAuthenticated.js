export const isAuthenticated = (req, res, next) => {
  if (!req.isAuthenticated()) {
    return res
      .status(401)
      .json({ message: "Unauthorized. Please login first!" });
  }

  next();
};
