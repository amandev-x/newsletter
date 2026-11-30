export const getPagination = (req) => {
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 100000);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
  return { page, limit, offset: (page - 1) * limit };
};
