// Envuelve un controlador async para que cualquier rechazo de promesa se
// reenvíe a next(err) en vez de quedar sin capturar (lo que tumbaría el
// proceso en Node). Evita repetir try/catch en cada controlador.
module.exports = function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
