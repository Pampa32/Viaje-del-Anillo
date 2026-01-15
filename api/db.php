<?php
// CORS / preflight para Capacitor (capacitor://localhost) y web
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
  http_response_code(200);
  exit;
}


// api/db.php
// Conexión PDO centralizada. Devuelve siempre un PDO listo para usar.

function db(): PDO {
  static $pdo = null;
  if ($pdo instanceof PDO) return $pdo;

  $cfg = require __DIR__ . '/config.php';

  $host    = $cfg['host']    ?? '127.0.0.1';
  $name    = $cfg['db']      ?? '';
  $user    = $cfg['user']    ?? '';
  $pass    = $cfg['pass']    ?? '';
  $charset = $cfg['charset'] ?? 'utf8mb4';

  if ($name === '') {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
      'ok' => false,
      'error' => 'Missing DB name in api/config.php',
      'where' => 'api/db.php'
    ], JSON_UNESCAPED_UNICODE);
    exit;
  }

  $dsn = "mysql:host={$host};dbname={$name};charset={$charset}";

  $options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
  ];

  try {
    $pdo = new PDO($dsn, $user, $pass, $options);
    return $pdo;
  } catch (Throwable $e) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
      'ok' => false,
      'error' => 'DB connection failed',
      // Descomenta solo para debug puntual:
      // 'detail' => $e->getMessage(),
      'where' => 'api/db.php'
    ], JSON_UNESCAPED_UNICODE);
    exit;
  }
}
