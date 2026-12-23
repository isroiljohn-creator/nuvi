// Faqat sayt formasi uchun: istalgan saytdan yuborsa boʻladi, cookie ishlatilmaydi.
export default (req, res, next) => {
  res.set({ 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'cross-origin-resource-policy': 'cross-origin' });
  req.method === 'OPTIONS' ? res.sendStatus(204) : next();
};
