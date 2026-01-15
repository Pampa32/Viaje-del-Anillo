<?php
require_once __DIR__ . '/db.php';

header('Content-Type: application/json; charset=utf-8');

/**
 * CORS + cookies de sesión para apps Capacitor (Android/iOS)
 * Orígenes típicos:
 *  - http://localhost / https://localhost (Android WebView)
 *  - capacitor://localhost (iOS)
 */
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowed = [
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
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

// Cookies de sesión compatibles con app (cross-site)
session_set_cookie_params([
  'lifetime' => 0,
  'path' => '/',
  'secure' => true,      // Hostinger -> https
  'httponly' => true,
  'samesite' => 'None',  // clave para que la cookie viaje desde la app
]);

session_start();

if (empty($_SESSION['user_id']) || empty($_SESSION['run_id'])) {
  http_response_code(401);
  echo json_encode(['ok' => false, 'error' => 'No autorizado']);
  exit;
}

$userId = (int)$_SESSION['user_id'];
$runId  = (int)$_SESSION['run_id'];

// Total simbólico del viaje (último punto del mapa)
$KM_TOTAL_SIMBOLICOS = 2923.0;

try {
  $pdo = db();

  // Run + usuario
  $stmt = $pdo->prepare("
    SELECT
      jr.id AS run_id,
      jr.user_id,
      jr.started_at,
      jr.km_real,
      jr.km_scale,
      jr.current_hito_id,
      u.display_name
    FROM journey_runs jr
    JOIN users u ON u.id = jr.user_id
    WHERE jr.id = ?
      AND jr.user_id = ?
      AND jr.ended_at IS NULL
    LIMIT 1
  ");
  $stmt->execute([$runId, $userId]);
  $run = $stmt->fetch(PDO::FETCH_ASSOC);

  if (!$run) {
    http_response_code(404);
    echo json_encode(['ok' => false, 'error' => 'Run no encontrado']);
    exit;
  }

  $kmReal  = (float)$run['km_real'];
  $kmScale = (float)$run['km_scale'];
  $kmSim   = $kmReal * $kmScale;

  // Historial: hitos desbloqueados
  $stmt = $pdo->prepare("
    SELECT hito_id, unlocked_at, km_real_at_unlock
    FROM journey_progress
    WHERE run_id = ?
    ORDER BY hito_id ASC
  ");
  $stmt->execute([$runId]);
  $history = $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];

  // Normaliza tipos
  $historyOut = [];
  foreach ($history as $row) {
    $historyOut[] = [
      'hito_id' => (int)$row['hito_id'],
      'unlocked_at' => $row['unlocked_at'],
      'km_real_at_unlock' => ($row['km_real_at_unlock'] !== null) ? (float)$row['km_real_at_unlock'] : null,
    ];
  }

  echo json_encode([
    'ok' => true,
    'run' => [
      'user_id' => (int)$run['user_id'],
      'display_name' => $run['display_name'],
      'run_id' => (int)$run['run_id'],
      'started_at' => $run['started_at'],
      'km_real' => $kmReal,
      'km_scale' => $kmScale,
      'km_simbolicos' => $kmSim,
      'current_hito_id' => (int)$run['current_hito_id'],
    ],
    'totals' => [
      'km_total_simbolicos' => $KM_TOTAL_SIMBOLICOS,
    ],
    'history' => $historyOut,
  ]);

} catch (Throwable $e) {
  http_response_code(500);
  echo json_encode([
    'ok' => false,
    'error' => 'No se pudo obtener el estado',
    'details' => $e->getMessage(),
  ]);
}
