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
  'https://nicopampa.com',
  'null',
];

if ($origin && in_array($origin, $allowed, true)) {
  header("Access-Control-Allow-Origin: {$origin}");
  header("Vary: Origin");
  header("Access-Control-Allow-Credentials: true");
  header("Access-Control-Allow-Headers: Content-Type, Authorization");
  header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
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

// Comprobar sesión
if (!isset($_SESSION['user_id'])) {
  http_response_code(401);
  echo json_encode(["error" => "No autenticado"]);
  exit;
}

$userId = (int)$_SESSION['user_id'];

try {
  $pdo = db();

  // 1) Obtener el run actual del usuario
  $stmt = $pdo->prepare("SELECT id FROM journey_runs WHERE user_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1");
  $stmt->execute([$userId]);
  $currentRun = $stmt->fetch(PDO::FETCH_ASSOC);

  if ($currentRun) {
    $runId = (int)$currentRun['id'];

    // 2) Marcar el run como terminado
    $stmt = $pdo->prepare("UPDATE journey_runs SET ended_at = NOW() WHERE id = ?");
    $stmt->execute([$runId]);
  }

  // 3) Crear nuevo run desde cero
  $stmt = $pdo->prepare("
    INSERT INTO journey_runs (user_id, km_real, km_scale, current_hito_id, created_at)
    VALUES (?, 0, 1.0000, 1, NOW())
  ");
  $stmt->execute([$userId]);

  // 4) Guardar el nuevo run en sesión
  $_SESSION['run_id'] = (int)$pdo->lastInsertId();

  echo json_encode([
    "ok" => true,
    "message" => "Viaje reiniciado correctamente"
  ]);

} catch (Throwable $e) {
  http_response_code(500);
  echo json_encode([
    "error" => "No se pudo reiniciar",
    "details" => $e->getMessage()
  ]);
}
