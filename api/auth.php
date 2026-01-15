<?php
require_once __DIR__ . '/db.php';

header('Content-Type: application/json; charset=utf-8');

/**
 * CORS + cookies de sesión para Capacitor / WebView
 */
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

$allowed = [
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
  'ionic://localhost',
  'http://127.0.0.1',
  'https://127.0.0.1',
  'null',
];

if ($origin && in_array($origin, $allowed, true)) {
  header("Access-Control-Allow-Origin: $origin");
  header("Access-Control-Allow-Credentials: true");
  header("Access-Control-Allow-Headers: Content-Type");
  header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
  http_response_code(204);
  exit;
}

session_set_cookie_params([
  'lifetime' => 0,
  'path' => '/',
  'secure' => true,
  'httponly' => true,
  'samesite' => 'None',
]);

session_start();

$data = json_decode(file_get_contents("php://input"), true);
$code = trim($data['code'] ?? '');
$displayName = trim($data['display_name'] ?? 'Viajero');

if ($code === '') {
  http_response_code(400);
  echo json_encode(["ok" => false, "error" => "Código requerido"]);
  exit;
}

try {
  $pdo = db();

  // 1) Buscar usuario por código
  $stmt = $pdo->prepare("SELECT id FROM users WHERE code = ?");
  $stmt->execute([$code]);
  $user = $stmt->fetch(PDO::FETCH_ASSOC);

  if (!$user) {
    // 2) Crear usuario si no existe
    $stmt = $pdo->prepare("INSERT INTO users (code, display_name, created_at) VALUES (?, ?, NOW())");
    $stmt->execute([$code, $displayName]);
    $userId = (int)$pdo->lastInsertId();
  } else {
    $userId = (int)$user['id'];
  }

  // 3) Guardar sesión
  $_SESSION['user_id'] = $userId;

  // 4) Buscar run activo
  $stmt = $pdo->prepare("SELECT id FROM journey_runs WHERE user_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1");
  $stmt->execute([$userId]);
  $run = $stmt->fetch(PDO::FETCH_ASSOC);

  if (!$run) {
    // 5) Crear run inicial si no existe
    $stmt = $pdo->prepare("
      INSERT INTO journey_runs (user_id, km_real, km_scale, current_hito_id, created_at)
      VALUES (?, 0, 1.0000, 1, NOW())
    ");
    $stmt->execute([$userId]);
    $runId = (int)$pdo->lastInsertId();
  } else {
    $runId = (int)$run['id'];
  }

  $_SESSION['run_id'] = $runId;

  echo json_encode([
    "ok" => true,
    "user_id" => $userId,
    "run_id" => $runId
  ]);

} catch (Throwable $e) {
  http_response_code(500);
  echo json_encode([
    "ok" => false,
    "error" => "No se pudo autenticar",
    "details" => $e->getMessage()
  ]);
}
