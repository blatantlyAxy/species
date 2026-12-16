## The same rules as the Phaser and PixiJS tests (proto/phaser/src/rules.ts), rewritten in GDScript.
## Godot can't run Mayfly's TypeScript, so the deer's numbers are copied in by hand: this is the rewrite cost.
class_name Rules
extends RefCounted

const MAP := [
	"rr....bb..rr",
	"r..c...b...r",
	"...cc.......",
	"..........bb",
	".b....r....b",
	"bb...rr..c..",
	".....r..ccc.",
	"w........c..",
	"ww..........",
	".ww....bb...",
	"..ww...b....",
	"c..ww.......",
	"cc..ww...r..",
	"c....w...rr.",
	".....ww.....",
	"..b...ww..c.",
	".bb....w.cc.",
	"........ww..",
	"r...c....ww.",
	"rr.ccc....ww",
]
const W := 12
const H := 20

# Tile kinds, in the order of the tile pictures.
enum { GRASS, CLOVER, GRAZED, BRUSH, WATER, ROCK }
const NAMES := ["Grass", "Clover", "Grazed clover", "Tall brush", "Stream", "Rocks"]
const COST := [1, 1, 1, 2, 3, -1]       # Energy a step; -1 can't be crossed
const STOCK := [2.0, 4.0, 0.0, 1.0, 0.0, 0.0]
const LEGEND := {".": GRASS, "c": CLOVER, "b": BRUSH, "w": WATER, "r": ROCK}

# Copied from Mayfly's engine for the deer (Mobility 6, drain and upkeep): the TypeScript tests read these live.
const STEPS_PER_TURN := 5
const DRAIN_ENERGY := 4
const DRAIN_FOOD := 5
const REST_GAIN := 25
const SEASON_LEN := 6
const SEASON_NAMES := ["Spring", "Summer", "Autumn", "Winter"]

var tiles := []   # [y][x] kind
var stock := []   # [y][x] food left
var deer := Vector2i(5, 9)
var facing := 1
var energy := 80
var food := 70
var turn := 0
var steps_left := STEPS_PER_TURN

func _init() -> void:
	for y in H:
		var row := []
		var srow := []
		for x in W:
			var k: int = LEGEND.get(MAP[y][x], GRASS)
			row.append(k)
			srow.append(STOCK[k])
		tiles.append(row)
		stock.append(srow)

static func season_of(t: int) -> int:
	return (t / SEASON_LEN) % 4

func inside(p: Vector2i) -> bool:
	return p.x >= 0 and p.y >= 0 and p.x < W and p.y < H

func cost_at(p: Vector2i) -> int:
	return COST[tiles[p.y][p.x]] if inside(p) else -1

## Cheapest way in Energy, fewest steps on a tie. Returns {} when there is none.
## Each step is {pos, turn}; turn 0 is this turn.
func plan_to(to: Vector2i) -> Dictionary:
	if not inside(to) or cost_at(to) < 0 or to == deer:
		return {}
	var best := {deer: [0, 0, null]}
	var open: Array[Vector2i] = [deer]
	while not open.is_empty():
		open.sort_custom(func(a, b): return best[a][0] < best[b][0] or (best[a][0] == best[b][0] and best[a][1] < best[b][1]))
		var cur: Vector2i = open.pop_front()
		if cur == to:
			break
		for d in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			var nxt: Vector2i = cur + d
			var c := cost_at(nxt)
			if c < 0:
				continue
			var e: int = best[cur][0] + c
			var n: int = best[cur][1] + 1
			if not best.has(nxt) or e < best[nxt][0] or (e == best[nxt][0] and n < best[nxt][1]):
				best[nxt] = [e, n, cur]
				if not open.has(nxt):
					open.append(nxt)
	if not best.has(to):
		return {}
	var path: Array[Vector2i] = []
	var p = to
	while p != deer:
		path.push_front(p)
		p = best[p][2]
	var left := steps_left
	var t := 0
	var spent := 0
	var arrive := energy
	var steps := []
	for q in path:
		if left == 0:
			t += 1
			left = STEPS_PER_TURN
			arrive -= DRAIN_ENERGY
		left -= 1
		spent += cost_at(q)
		arrive -= cost_at(q)
		steps.append({"pos": q, "turn": t})
	return {"to": to, "steps": steps, "energy": spent, "turns": t, "arrive": arrive}

## One step to a next-door tile. Ends the turn first if this turn's steps are used up.
func step_to(p: Vector2i) -> Dictionary:
	var c := cost_at(p)
	if c < 0 or absi(p.x - deer.x) + absi(p.y - deer.y) != 1:
		return {"ok": false, "why": "blocked"}
	var ended := false
	var season_changed := false
	if steps_left == 0:
		season_changed = end_turn()
		ended = true
	if energy < c:
		return {"ok": false, "why": "tired"}
	if p.x != deer.x:
		facing = 1 if p.x > deer.x else -1
	deer = p
	energy -= c
	steps_left -= 1
	return {"ok": true, "turn_ended": ended, "season_changed": season_changed}

func end_turn() -> bool:
	var before := season_of(turn)
	turn += 1
	energy = maxi(0, energy - DRAIN_ENERGY)
	food = maxi(0, food - DRAIN_FOOD)
	steps_left = STEPS_PER_TURN
	var winter := season_of(turn) == 3
	for y in H:
		for x in W:
			var k: int = tiles[y][x]
			var top: float = STOCK[CLOVER] if k == GRAZED else STOCK[k]
			if not winter and stock[y][x] < top:
				stock[y][x] = minf(top, stock[y][x] + 0.25)
			if k == GRAZED and stock[y][x] >= 2.0:
				tiles[y][x] = CLOVER
	return season_of(turn) != before

## Mayfly's foragingCost, copied by hand.
static func foraging_cost(s: float) -> int:
	if s < 1.0: return 9
	if s < 2.5: return 7
	if s < 4.5: return 5
	return 4

func eat_preview() -> Dictionary:
	var s: float = stock[deer.y][deer.x]
	var k: int = tiles[deer.y][deer.x]
	var e := foraging_cost(s)
	var f := roundi(s * (7.0 if k == CLOVER else 5.0))
	if s < 1.0:
		return {"food": 0, "energy": e, "why": "Eaten down. It grows back." if k == GRAZED else "Nothing to eat here."}
	if energy < e:
		return {"food": f, "energy": e, "why": "Too tired to forage. Rest first."}
	return {"food": f, "energy": e, "why": ""}

func eat() -> Dictionary:
	var p := eat_preview()
	if p.why != "":
		return {"ok": false}
	energy -= p.energy
	food = mini(100, food + p.food)
	stock[deer.y][deer.x] = maxf(0.0, stock[deer.y][deer.x] - 2.0)
	if tiles[deer.y][deer.x] == CLOVER and stock[deer.y][deer.x] < 1.0:
		tiles[deer.y][deer.x] = GRAZED
	return {"ok": true, "food": p.food, "season_changed": end_turn()}

func rest() -> Dictionary:
	var before := energy
	energy = mini(100, energy + REST_GAIN)
	return {"gained": energy - before, "season_changed": end_turn()}
