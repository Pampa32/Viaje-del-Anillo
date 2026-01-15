<?php
// api/add_km.php
// Suma kilómetros reales al run activo y recalcula el próximo hito (current_hito_id).

require_once __DIR__ . '/db.php';

header('Content-Type: application/json; charset=utf-8');

// CORS + cookies de sesión para apps Capacitor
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

session_set_cookie_params([
  'lifetime' => 0,
  'path' => '/',
  'secure' => true,
  'httponly' => true,
  'samesite' => 'None',
]);

session_start();
$pdo = null;

try {
  // Comprobar sesión
  if (!isset($_SESSION['user_id'], $_SESSION['run_id'])) {
    http_response_code(401);
    echo json_encode(["ok" => false, "error" => "No autenticado"], JSON_UNESCAPED_UNICODE);
    exit;
  }

  $userId = (int)$_SESSION['user_id'];
  $runId  = (int)$_SESSION['run_id'];

  // Leer payload JSON
  $raw = file_get_contents("php://input");
  $data = json_decode($raw ?: "{}", true);
  if (!is_array($data)) $data = [];

  $kmDelta = (float)($data['km_delta'] ?? 0);

  if (!is_finite($kmDelta) || $kmDelta <= 0) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "km_delta inválido"], JSON_UNESCAPED_UNICODE);
    exit;
  }

  // Límite “anti-locura” para evitar sumar 999999 por error
  if ($kmDelta > 500) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "km_delta demasiado alto"], JSON_UNESCAPED_UNICODE);
    exit;
  }

  $pdo = db();
  $pdo->beginTransaction();

  // Leer run actual (bloqueo para evitar carreras si dos clicks)
  $st = $pdo->prepare("SELECT id, user_id, km_real, km_scale, current_hito_id FROM journey_runs WHERE id = ? AND user_id = ? FOR UPDATE");
  $st->execute([$runId, $userId]);
  $run = $st->fetch();

  if (!$run) {
    $pdo->rollBack();
    http_response_code(404);
    echo json_encode(["ok" => false, "error" => "Run no encontrado"], JSON_UNESCAPED_UNICODE);
    exit;
  }

  $kmRealBefore = (float)$run['km_real'];
  $kmScale      = (float)$run['km_scale'];
  if (!is_finite($kmScale) || $kmScale <= 0) $kmScale = 1.0;

  $kmRealAfter = $kmRealBefore + $kmDelta;
  $kmJourney   = $kmRealAfter * $kmScale;

  // --- Recalcular current_hito_id leyendo data/hitos.json ---
  $hitosPath = realpath(__DIR__ . '/../data/hitos.json');
  // En este proyecto, current_hito_id representa el *hito actual alcanzado*.
  // (La UI usa hitoSiguiente para el tramo hacia el próximo.)
  $nextHitoId = (int)$run['current_hito_id'];

  // Helper: intentar sacar la “distancia acumulada” del hito, con varios nombres posibles.
  $getThreshold = function(array $h) {
    $candidates = [
      // Campo canónico de ./data/hitos.json
      'distanciaDesdeInicioKm',
      // Alias tolerantes por si se cambia el schema del JSON
      'km', 'km_total', 'kmTotal', 'kmAcum', 'km_acum', 'km_acumulado', 'km_acumulados',
      'distancia', 'distancia_km', 'distanciaKm', 'total_km', 'totalKm',
      'hastaKm', 'hasta_km', 'kmFrodo', 'km_frodo'
    ];
    foreach ($candidates as $k) {
      if (isset($h[$k]) && is_numeric($h[$k])) return (float)$h[$k];
    }
    return null;
  };

  $unlockedHitos = [];
  $lastHitoId = null;

  if ($hitosPath && file_exists($hitosPath)) {
    $hitosJson = file_get_contents($hitosPath);
    $hitos = json_decode($hitosJson ?: "[]", true);
    if (is_array($hitos) && count($hitos) > 0) {

      // Construir lista de (id, threshold)
      $list = [];
      foreach ($hitos as $h) {
        $id = (int)($h['id'] ?? 0);
        if ($id <= 0) continue;
        $thr = $getThreshold($h);
        if ($thr === null) continue; // si no hay km acumulados, no podemos usarlo para cálculo
        $list[] = ['id' => $id, 'thr' => (float)$thr];
      }

      // Orden por distancia (y por id como desempate). Este JSON es canónico y debería venir ya ordenado,
      // pero no nos fiamos.
      usort($list, function($a, $b) {
        $cmp = ($a['thr'] <=> $b['thr']);
        if ($cmp !== 0) return $cmp;
        return ($a['id'] <=> $b['id']);
      });

      if (count($list) > 0) {
        $last = end($list);
        $lastHitoId = (int)$last['id'];

        // current_hito_id = último hito con distancia <= kmJourney
        // Si aún no llegaste al primero (normalmente id=1 a 0 km), cae en el id mínimo.
        $nextHitoId = (int)$list[0]['id'];
        foreach ($list as $row) {
          if ((float)$row['thr'] <= $kmJourney) {
            $nextHitoId = (int)$row['id'];
          } else {
            break;
          }
        }

        // Hitos desbloqueados = todos los hitos con distancia <= kmJourney
        foreach ($list as $row) {
          if ((float)$row['thr'] <= $kmJourney) {
            $unlockedHitos[] = $row;
            continue;
          }
          break;
        }
      }
    }
  }

  // Actualizar run
  $stUp = $pdo->prepare("UPDATE journey_runs SET km_real = ?, current_hito_id = ? WHERE id = ? AND user_id = ?");
  $stUp->execute([$kmRealAfter, $nextHitoId, $runId, $userId]);

  // Registrar en journey_progress los hitos desbloqueados (si podemos)
  if (count($unlockedHitos) > 0) {
    $ins = $pdo->prepare("INSERT IGNORE INTO journey_progress (run_id, hito_id, km_real_at_unlock) VALUES (?, ?, ?)");
    foreach ($unlockedHitos as $row) {
      $thr = (float)$row['thr'];
      // km_real_at_unlock aproximado: el km real necesario para llegar a ese threshold con esta escala
      $kmRealAtUnlock = $kmScale > 0 ? ($thr / $kmScale) : $kmRealAfter;
      $ins->execute([$runId, (int)$row['id'], $kmRealAtUnlock]);
    }
  }

  $pdo->commit();

  echo json_encode([
    "ok" => true,
    "km_real" => round($kmRealAfter, 2),
    "km_journey" => round($kmJourney, 2),
    "current_hito_id" => (int)$nextHitoId,
    "last_hito_id" => $lastHitoId
  ], JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
  if ($pdo && $pdo->inTransaction()) $pdo->rollBack();
  http_response_code(500);
  echo json_encode([
    "ok" => false,
    "error" => "No se pudo sumar km",
    "details" => $e->getMessage()
  ], JSON_UNESCAPED_UNICODE);
}
