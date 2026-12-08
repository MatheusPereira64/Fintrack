// O módulo nativo não existe no Jest: a captura devolve um caminho falso.
module.exports = {
  __esModule: true,
  captureRef: jest.fn(() => Promise.resolve('/tmp/fintrack-summary.png')),
  default: 'ViewShot',
};
