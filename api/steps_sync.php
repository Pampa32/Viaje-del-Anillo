<?php
// steps_sync.php
require 'conexion.php';

$data = json_decode(file_get_contents('php://input'), true);
$user = $data['userId'] ?? '';
$stepsToday = intval($data['stepsToday'] ?? 0);
$deltaSteps = intval($data['deltaSteps'] ?? 0);
$deltaKm = floatval($data['deltaKm'] ?? 0);

$today = date('Y-m-d');

$db->beginTransaction();

// 1) upsert de pasos sincronizados del día
$stmt = $db->prepare("
  INSERT INTO steps_sync_log (user_id, day, steps_synced)
  VALUES (?, ?, ?)
  ON DUPLICATE KEY UPDATE steps_synced = VALUES(steps_synced)
");
$stmt->execute([$user, $today, $stepsToday]);

// 2) sumar km al progreso
$stmt2 = $db->prepare("UPDATE progreso SET km = km + ? WHERE user_id = ?");
$stmt2->execute([$deltaKm, $user]);

$db->commit();

echo json_encode(['ok' => true]);
