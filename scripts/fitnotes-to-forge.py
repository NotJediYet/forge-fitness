"""Convert a FitNotes (Android) backup into a Forge backup (format v2).

Usage: python3 -I convert.py <FitNotes_Backup.fitnotes> <seed.json> <out.json>
The FitNotes file is opened read-only. Exercises whose names match Forge's built-in library are mapped onto it
(so they keep translations); others become custom exercises.
"""
import json, sqlite3, sys, time
from datetime import datetime, timezone

src, seed_path, out_path = sys.argv[1], sys.argv[2], sys.argv[3]  # see README
con = sqlite3.connect(f"file:{src}?mode=ro", uri=True)
con.row_factory = sqlite3.Row
q = lambda sql, *a: con.execute(sql, a).fetchall()
seed = json.load(open(seed_path))
now = int(time.time() * 1000)

# FitNotes exercise_type_id → Forge type
FN_TYPES = {0: 'weight_reps', 1: 'distance_time', 2: 'weight_distance', 3: 'weight_time', 4: 'reps_distance',
            5: 'reps_time', 6: 'weight', 7: 'reps', 8: 'distance', 9: 'time'}
FIELDS = {'weight_reps': {'weight', 'reps'}, 'distance_time': {'distance', 'duration'},
          'weight_distance': {'weight', 'distance'}, 'weight_time': {'weight', 'duration'},
          'reps_distance': {'reps', 'distance'}, 'reps_time': {'reps', 'duration'}, 'weight': {'weight'},
          'reps': {'reps'}, 'distance': {'distance'}, 'time': {'duration'}}
WITHOUT_WEIGHT = {'weight_reps': 'reps', 'weight_time': 'time', 'weight_distance': 'distance'}

def argb_to_hex(value):
    return '#%06X' % (value & 0xFFFFFF)

# --- categories: Forge built-ins first (ids 1..8), then FitNotes-only ones -------------------------------
categories, cat_id_by_name = [], {}
for i, c in enumerate(seed['categories']):
    categories.append({'id': i + 1, 'name': c['name'], 'color': c['color'], 'sort_order': i})
    cat_id_by_name[c['name'].lower()] = i + 1
fn_cat_to_forge = {}
for row in q("SELECT _id, name, colour FROM Category ORDER BY _id"):
    key = row['name'].strip().lower()
    if key not in cat_id_by_name:
        new_id = len(categories) + 1
        categories.append({'id': new_id, 'name': row['name'].strip()[:100], 'color': argb_to_hex(row['colour']),
                           'sort_order': new_id - 1})
        cat_id_by_name[key] = new_id
    fn_cat_to_forge[row['_id']] = cat_id_by_name[key]

# --- exercises: full Forge library, then FitNotes-only exercises ------------------------------------------
exercises, ex_by_name = [], {}
for cat_name, items in seed['exercises'].items():
    for item in items:
        name, typ = item[0], (item[1] if len(item) > 1 and item[1] else 'weight_reps')
        ex = {'id': len(exercises) + 1, 'name': name, 'category_id': cat_id_by_name[cat_name.lower()], 'type': typ,
              'notes': None, 'weight_unit': None, 'distance_unit': None, 'is_custom': 0, 'created_at': now}
        exercises.append(ex)
        ex_by_name[name.lower()] = ex

def used_fields(fn_exercise_id):
    r = con.execute("""SELECT MAX(metric_weight) w, MAX(reps) r, MAX(distance) d, MAX(duration_seconds) t
                       FROM training_log WHERE exercise_id = ?""", (fn_exercise_id,)).fetchone()
    used = set()
    if (r['w'] or 0) > 0: used.add('weight')
    if (r['r'] or 0) > 0: used.add('reps')
    if (r['d'] or 0) > 0: used.add('distance')
    if (r['t'] or 0) > 0: used.add('duration')
    return used

fn_ex_to_forge, type_overrides, custom_names = {}, [], []
for row in q("SELECT _id, name, category_id, exercise_type_id, notes, weight_unit_id FROM exercise ORDER BY _id"):
    name = row['name'].strip()[:200]
    fn_type = FN_TYPES.get(row['exercise_type_id'], 'weight_reps')
    used = used_fields(row['_id'])
    existing = ex_by_name.get(name.lower())
    if existing:
        # Keep the built-in type unless the FitNotes data uses a field it doesn't have (e.g. weighted crunches).
        if not used <= FIELDS[existing['type']]:
            type_overrides.append(f"{name}: {existing['type']} → {fn_type}")
            existing['type'] = fn_type
        if row['notes']:
            existing['notes'] = row['notes'][:2000]
        fn_ex_to_forge[row['_id']] = existing['id']
        continue
    typ = fn_type
    if typ in WITHOUT_WEIGHT and 'weight' not in used:
        typ = WITHOUT_WEIGHT[typ]
    weight_unit = {1: 'kg', 2: 'lb'}.get(row['weight_unit_id'])
    ex = {'id': len(exercises) + 1, 'name': name, 'category_id': fn_cat_to_forge.get(row['category_id'], 1),
          'type': typ, 'notes': (row['notes'] or None) and row['notes'][:2000], 'weight_unit': weight_unit,
          'distance_unit': None, 'is_custom': 1, 'created_at': now}
    exercises.append(ex)
    ex_by_name[name.lower()] = ex
    fn_ex_to_forge[row['_id']] = ex['id']
    custom_names.append(name)

ex_type = {e['id']: e['type'] for e in exercises}

# --- supersets (FitNotes "workout groups") ------------------------------------------------------------------
group_of = {}  # (date, forge exercise id) → superset id
for row in q("SELECT g._id gid, ge.exercise_id, ge.date FROM WorkoutGroupExercise ge JOIN WorkoutGroup g ON g._id = ge.workout_group_id"):
    group_of[(row['date'][:10], fn_ex_to_forge.get(row['exercise_id']))] = row['gid']

# --- notes on sets ---------------------------------------------------------------------------------------
notes = {r['owner_id']: r['comment'].strip()[:500] for r in q("SELECT owner_id, comment FROM Comment WHERE owner_type_id = 1")}

# --- workout entries & sets ----------------------------------------------------------------------------------
logs = q("""SELECT _id, exercise_id, substr(date, 1, 10) AS day, metric_weight, reps, distance, duration_seconds
            FROM training_log ORDER BY day, _id""")
entries, sets, entry_of = [], [], {}
days = {}
for r in logs:
    days.setdefault(r['day'], [])
    ex_id = fn_ex_to_forge[r['exercise_id']]
    key = (r['day'], ex_id)
    if key not in entry_of:
        entry_of[key] = {'id': 0, 'date': r['day'], 'exercise_id': ex_id, 'position': 0,
                         'superset_id': group_of.get(key), 'target_sets': None, 'target_note': None, 'created_at': now}
        days[r['day']].append(entry_of[key])
    entry = entry_of[key]
    fields = FIELDS[ex_type[ex_id]]
    entry.setdefault('_sets', []).append({
        'weight': float(r['metric_weight']) if 'weight' in fields else None,
        'reps': int(r['reps']) if 'reps' in fields else None,
        'distance': float(r['distance']) if 'distance' in fields else None,
        'duration': int(r['duration_seconds']) if 'duration' in fields else None,
        'note': notes.get(r['_id']),
    })

for day in sorted(days):
    ordered, placed = [], set()
    for e in days[day]:  # first-appearance order, superset members gathered behind the first member
        if id(e) in placed: continue
        group = [e] if e['superset_id'] is None else [x for x in days[day] if x['superset_id'] == e['superset_id']]
        if len(group) < 2:
            e['superset_id'] = None
            group = [e]
        for x in group:
            ordered.append(x); placed.add(id(x))
    for pos, e in enumerate(ordered):
        e['id'] = len(entries) + 1
        e['position'] = pos
        for spos, s in enumerate(e.pop('_sets')):
            sets.append({'id': len(sets) + 1, 'entry_id': e['id'], 'position': spos, **s, 'created_at': now})
        entries.append(e)

# --- settings ---------------------------------------------------------------------------------------------
st = q("SELECT metric, first_day_of_week, weight_increment, rest_timer_seconds, rest_timer_auto_start FROM settings")[0]
settings = {
    'weightUnit': 'kg' if st['metric'] else 'lb',
    'distanceUnit': 'km' if st['metric'] else 'mi',
    'weekStartsOn': '0' if st['first_day_of_week'] == 1 else '1',  # FitNotes uses Java's SUNDAY = 1, MONDAY = 2
    'autoStartRest': 'true' if st['rest_timer_auto_start'] else 'false',
}
if st['rest_timer_seconds']:
    settings['restSeconds'] = str(int(st['rest_timer_seconds']))
if st['weight_increment']:
    settings['weightStepKg' if st['metric'] else 'weightStepLb'] = str(st['weight_increment'])

backup = {
    'format': 'forge-fitness-backup', 'version': 2,
    'exportedAt': datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z'),
    'settings': [{'key': k, 'value': v} for k, v in settings.items()],
    'categories': categories, 'exercises': exercises, 'workout_entries': entries, 'sets': sets,
    'routines': [], 'routine_exercises': [],
}
json.dump(backup, open(out_path, 'w'), ensure_ascii=False)
print(json.dumps({
    'workouts': len(days), 'entries': len(entries), 'sets': len(sets), 'notes': sum(1 for s in sets if s['note']),
    'supersets': len({(e['date'], e['superset_id']) for e in entries if e['superset_id']}),
    'library_matches': len(fn_ex_to_forge) - len(custom_names), 'custom_exercises': custom_names,
    'type_overrides': type_overrides, 'settings': settings,
}, indent=1, ensure_ascii=False))
