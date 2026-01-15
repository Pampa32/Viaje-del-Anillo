<?php
// api/ping.php
// Devuelve si hay sesión activa (para auto-login) y sirve también como test de conectividad desde Capacitor.

header('Content-Type: application/json; charset=utf-8');

// CORS + cookies de sesión para apps Capacitor (origin típico: http(s)://localhost)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowed = [
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
  'http://127.0.0.1',
  'https://127.0.0.1',
  'null',
];

if (in_array($origin, $allowed, true)) {
  header("Access-Control-Allow-Origin: $origin");
  header("Access-Control-Allow-Credentials: true");
  header("Access-Control-Allow-Headers: Content-Type");
  header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
  http_response_code(204);
  exit;
}

// Cookies de sesión compatibles con app (cross-site)
session_set_cookie_params([
  'lifetime' => 0,
  'path' => '/',
  'secure' => true,     
  'httponly' => true,
  'samesite' => 'None',  
]);

session_start();

echo json_encode([
  'ok' => true,
  'auth' => isset($_SESSION['user_id'], $_SESSION['run_id']),
]);
