"""Sync the Z PM relationship graph into Neo4j and answer link questions."""

import json
import os
import sys
from collections import defaultdict, deque
from datetime import datetime

import psycopg
from neo4j import GraphDatabase
from psycopg.rows import dict_row

RELATIONS = {
    "owns": "Owns the task",
    "commented": "Commented on the task",
    "precedes": "Must finish first",
    "contains": "Parent task",
    "facilitates": "Facilitates the meeting",
    "attends": "Attends the meeting",
    "leads": "Leads an agenda topic",
    "action": "Owns a meeting action",
    "about": "Meeting about the task",
    "tracks": "Tracker for the task",
    "rolls_up": "Rolls up to a tracker",
    "raises": "Issue on the task",
    "watches": "Owns the issue",
    "noted": "Wrote an issue note",
    "decided": "Decision from the meeting",
    "includes": "Report includes the task",
    "files": "Folder for the task",
    "sent": "Sent the message",
    "received": "Received the message",
    "mentions": "Message about the task",
}

LEAD_RANK = {"organization": 0, "project": 1, "tracker": 2, "user": 3}
COLUMN_CHUNK = 8
STRUCTURE_EDGES = {
    "supervises": {"style": "dash", "color": "#305496"},
    "owns": {"style": "dash", "color": "#8aa0b8"},
    "has_meeting": {"style": "dash", "color": "#6b7c93"},
    "about": {"style": "dash", "color": "#b8883a"},
    "step": {"style": "solid", "color": "#3d6b8a"},
    "precedes": {"style": "solid", "color": "#c4554a"},
    "subtask": {"style": "solid", "color": "#c4554a"},
}


def node_id(kind, ref):
    return f"{kind}:{ref}"


def public_node(data):
    return {"id": data["id"], "kind": data["kind"], "label": data["label"], "ref": data["ref"]}


def neo4j_driver():
    uri = os.environ.get("NEO4J_URI", "bolt://localhost:7687")
    user = os.environ.get("NEO4J_USER", "neo4j")
    password = os.environ.get("NEO4J_PASSWORD", "zpmneo4j")
    return GraphDatabase.driver(uri, auth=(user, password))


def collect_graph(connection):
    """Read Postgres and return nodes + directed edges for Neo4j sync."""
    nodes = {}
    edges = []

    def add_node(kind, ref, label, **attrs):
        if not ref:
            return None
        key = node_id(kind, ref)
        if key not in nodes:
            nodes[key] = {"id": key, "kind": kind, "label": label or ref, "ref": ref, **attrs}
        return key

    def link(left, right, relation):
        if left and right and left != right and left in nodes and right in nodes:
            edges.append({"source": left, "target": right, "relation": relation})

    with connection.cursor() as cursor:
        cursor.execute("SELECT id, first_name, last_name, role, permission FROM users")
        for row in cursor.fetchall():
            add_node(
                "user", row["id"], f"{row['first_name']} {row['last_name']}".strip(),
                role=row["role"] or "", permission=row["permission"] or "",
            )

        cursor.execute("""
            SELECT id, name, owner_id, predecessor_id, parent_id, pillar, planned_start, planned_end, level
            FROM tasks ORDER BY position
        """)
        tasks = cursor.fetchall()
        for row in tasks:
            add_node(
                "task", row["id"], row["name"],
                pillar=row["pillar"] or "",
                planned_start=row["planned_start"] or "",
                planned_end=row["planned_end"] or "",
                level=row["level"] or 0,
                parent_id=row["parent_id"] or "",
                owner_id=row["owner_id"] or "",
            )
        for row in tasks:
            task = node_id("task", row["id"])
            link(node_id("user", row["owner_id"]), task, "owns")
            link(node_id("task", row["predecessor_id"]), task, "precedes")
            link(node_id("task", row["parent_id"]), task, "contains")

        cursor.execute("SELECT task_id, author_id FROM task_comments")
        for row in cursor.fetchall():
            link(node_id("user", row["author_id"]), node_id("task", row["task_id"]), "commented")

        cursor.execute("SELECT id, title, facilitator_id, task_id, date FROM meetings")
        for row in cursor.fetchall():
            meeting = add_node("meeting", row["id"], row["title"], when=row["date"] or "")
            link(node_id("user", row["facilitator_id"]), meeting, "facilitates")
            link(meeting, node_id("task", row["task_id"]), "about")

        cursor.execute("SELECT meeting_id, user_id FROM meeting_participants")
        for row in cursor.fetchall():
            link(node_id("user", row["user_id"]), node_id("meeting", row["meeting_id"]), "attends")

        cursor.execute("SELECT meeting_id, owner_id FROM agenda_items")
        for row in cursor.fetchall():
            link(node_id("user", row["owner_id"]), node_id("meeting", row["meeting_id"]), "leads")

        cursor.execute("""
            SELECT agenda_items.meeting_id, action_items.owner_id
            FROM action_items
            JOIN agenda_items ON agenda_items.id = action_items.agenda_id
        """)
        for row in cursor.fetchall():
            link(node_id("user", row["owner_id"]), node_id("meeting", row["meeting_id"]), "action")

        cursor.execute("SELECT id, name, task_id, parent_id FROM trackers")
        trackers = cursor.fetchall()
        for row in trackers:
            add_node("tracker", row["id"], row["name"])
        for row in trackers:
            tracker = node_id("tracker", row["id"])
            link(tracker, node_id("task", row["task_id"]), "tracks")
            link(tracker, node_id("tracker", row["parent_id"]), "rolls_up")

        cursor.execute("SELECT id, title, task_id, owner_id FROM issues")
        for row in cursor.fetchall():
            issue = add_node("issue", row["id"], row["title"])
            link(issue, node_id("task", row["task_id"]), "raises")
            link(node_id("user", row["owner_id"]), issue, "watches")

        cursor.execute("SELECT issue_id, author_id FROM issue_notes")
        for row in cursor.fetchall():
            link(node_id("user", row["author_id"]), node_id("issue", row["issue_id"]), "noted")

        cursor.execute("SELECT id, title, meeting_id FROM decisions")
        for row in cursor.fetchall():
            decision = add_node("decision", row["id"], row["title"])
            link(decision, node_id("meeting", row["meeting_id"]), "decided")

        cursor.execute("SELECT id, name FROM reports")
        for row in cursor.fetchall():
            add_node("report", row["id"], row["name"])
        cursor.execute("SELECT report_id, task_id FROM report_tasks")
        for row in cursor.fetchall():
            link(node_id("report", row["report_id"]), node_id("task", row["task_id"]), "includes")

        cursor.execute("SELECT id, name, task_id FROM folders")
        for row in cursor.fetchall():
            folder = add_node("folder", row["id"], row["name"])
            link(folder, node_id("task", row["task_id"]), "files")

        cursor.execute("SELECT id, subject, from_id, to_id, task_id FROM messages")
        for row in cursor.fetchall():
            message = add_node("message", row["id"], row["subject"])
            link(node_id("user", row["from_id"]), message, "sent")
            link(node_id("user", row["to_id"]), message, "received")
            link(message, node_id("task", row["task_id"]), "mentions")

    return list(nodes.values()), edges


def sync_neo4j_plain(driver, nodes, edges):
    """Load nodes/edges into Neo4j (Community + Aura compatible, no APOC)."""
    with driver.session() as session:
        session.run(
            "CREATE CONSTRAINT entity_id IF NOT EXISTS FOR (n:Entity) REQUIRE n.id IS UNIQUE"
        )
        session.run("MATCH (n) DETACH DELETE n")
        session.run(
            """
            UNWIND $nodes AS row
            CREATE (n:Entity)
            SET n = row
            """,
            nodes=nodes,
        )
        session.run(
            """
            UNWIND $edges AS row
            MATCH (a:Entity {id: row.source})
            MATCH (b:Entity {id: row.target})
            CREATE (a)-[:RELATES {relation: row.relation}]->(b)
            """,
            edges=edges,
        )


def load_snapshot(driver):
    """Read Neo4j into an in-memory snapshot for diagram/analytics layout logic."""
    with driver.session() as session:
        node_rows = session.run(
            "MATCH (n:Entity) RETURN n.id AS id, properties(n) AS props"
        ).data()
        edge_rows = session.run(
            """
            MATCH (a:Entity)-[r:RELATES]->(b:Entity)
            RETURN a.id AS source, b.id AS target, r.relation AS relation
            """
        ).data()
    nodes = {}
    for row in node_rows:
        props = dict(row["props"])
        nodes[row["id"]] = props
    edges = [{"source": row["source"], "target": row["target"], "relation": row["relation"]} for row in edge_rows]
    return Snapshot(nodes, edges)


class Snapshot:
    """Undirected multi-graph view over Neo4j-synced nodes/edges."""

    def __init__(self, nodes, edges):
        self.nodes = nodes
        self.edges = edges
        self.adj = defaultdict(list)
        self.directed = defaultdict(list)
        for edge in edges:
            source, target, relation = edge["source"], edge["target"], edge["relation"]
            self.adj[source].append((target, relation, source, target))
            self.adj[target].append((source, relation, source, target))
            self.directed[source].append((target, relation))

    def __contains__(self, key):
        return key in self.nodes

    def degree(self, key):
        return len({(other, relation) for other, relation, *_ in self.adj.get(key, [])})

    def number_of_nodes(self):
        return len(self.nodes)

    def number_of_edges(self):
        return len(self.edges)

    def edges_by(self, relation):
        return [(edge["source"], edge["target"]) for edge in self.edges if edge["relation"] == relation]

    def public(self, key):
        return public_node(self.nodes[key])

    def neighbors(self, key):
        return self.adj.get(key, [])


def summary(graph):
    counts = {}
    catalog = {"user": [], "task": [], "meeting": []}
    for key, data in graph.nodes.items():
        counts[data["kind"]] = counts.get(data["kind"], 0) + 1
        if data["kind"] in catalog:
            catalog[data["kind"]].append(graph.public(key))
    for kind in catalog:
        catalog[kind].sort(key=lambda item: item["label"].lower())
    hubs = sorted(
        (graph.public(key) | {"links": graph.degree(key)} for key, data in graph.nodes.items() if data["kind"] in {"user", "task", "meeting"}),
        key=lambda item: item["links"],
        reverse=True,
    )[:8]
    return {"counts": counts, "edgeCount": graph.number_of_edges(), "hubs": hubs, "catalog": catalog}


def focus(graph, key):
    if key not in graph:
        raise KeyError(key)
    groups = {}
    for other, relation, *_rest in graph.neighbors(key):
        groups.setdefault(relation, {})
        groups[relation][other] = graph.public(other)
    ordered = []
    for relation, nodes in groups.items():
        ordered.append({
            "relation": relation,
            "label": RELATIONS.get(relation, relation),
            "nodes": sorted(nodes.values(), key=lambda item: item["label"].lower()),
        })
    ordered.sort(key=lambda item: item["label"])
    return {"focus": graph.public(key), "groups": ordered}


def path_between(graph, source, target):
    if source not in graph or target not in graph:
        raise KeyError(source if source not in graph else target)
    prev = {source: None}
    queue = deque([source])
    while queue:
        current = queue.popleft()
        if current == target:
            break
        for other, _relation, *_rest in graph.neighbors(current):
            if other not in prev:
                prev[other] = current
                queue.append(other)
    if target not in prev:
        return {"path": [], "steps": [], "connected": False}
    keys = []
    cursor = target
    while cursor is not None:
        keys.append(cursor)
        cursor = prev[cursor]
    keys.reverse()
    steps = []
    for left, right in zip(keys, keys[1:]):
        relations = sorted({relation for other, relation, *_rest in graph.neighbors(left) if other == right})
        steps.append({
            "from": graph.public(left),
            "to": graph.public(right),
            "relations": [{"relation": relation, "label": RELATIONS.get(relation, relation)} for relation in relations],
        })
    return {"path": [graph.public(key) for key in keys], "steps": steps, "connected": True}


def path_between_cypher(driver, source, target):
    with driver.session() as session:
        missing = session.run(
            """
            OPTIONAL MATCH (a:Entity {id: $source})
            OPTIONAL MATCH (b:Entity {id: $target})
            RETURN a IS NULL AS missingSource, b IS NULL AS missingTarget
            """,
            source=source, target=target,
        ).single()
        if missing["missingSource"] or missing["missingTarget"]:
            raise KeyError(source if missing["missingSource"] else target)
        record = session.run(
            """
            MATCH (a:Entity {id: $source}), (b:Entity {id: $target})
            MATCH path = shortestPath((a)-[:RELATES*]-(b))
            RETURN [n IN nodes(path) | {id: n.id, kind: n.kind, label: n.label, ref: n.ref}] AS nodes,
                   [r IN relationships(path) | r.relation] AS relations
            """,
            source=source, target=target,
        ).single()
        if not record:
            return {"path": [], "steps": [], "connected": False}
        keys = record["nodes"]
        relations = record["relations"]
        steps = []
        for index, relation in enumerate(relations):
            steps.append({
                "from": keys[index],
                "to": keys[index + 1],
                "relations": [{"relation": relation, "label": RELATIONS.get(relation, relation)}],
            })
        return {"path": keys, "steps": steps, "connected": True}


def _pretty_date(value):
    try:
        parsed = datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        return value or ""
    return parsed.strftime("%b %d, %Y").replace(" 0", " ")


def _chunk(columns, column_id, label, members):
    members.sort(key=lambda node: node["sort"])
    chunks = [members[index:index + COLUMN_CHUNK] for index in range(0, len(members), COLUMN_CHUNK)]
    for chunk_index, chunk in enumerate(chunks):
        assigned = column_id if len(chunks) == 1 else f"{column_id}-{chunk_index + 1}"
        for order, node in enumerate(chunk):
            node["column"] = assigned
            node["order"] = order
            node.pop("sort", None)
        columns.append({"id": assigned, "label": label, "kind": chunk[0]["kind"]})


def _topo_sort(member_ids, precedes):
    members = set(member_ids)
    incoming = {key: 0 for key in members}
    outgoing = defaultdict(list)
    for source, target in precedes:
        if source in members and target in members:
            outgoing[source].append(target)
            incoming[target] += 1
    queue = deque(sorted(key for key, count in incoming.items() if count == 0))
    ordered = []
    while queue:
        node = queue.popleft()
        ordered.append(node)
        for target in sorted(outgoing[node]):
            incoming[target] -= 1
            if incoming[target] == 0:
                queue.append(target)
    if len(ordered) != len(members):
        return sorted(members)
    return ordered


def _is_dag(nodes, edges):
    incoming = {key: 0 for key in nodes}
    outgoing = defaultdict(list)
    for source, target in edges:
        if source in incoming and target in incoming:
            outgoing[source].append(target)
            incoming[target] += 1
    queue = deque(key for key, count in incoming.items() if count == 0)
    seen = 0
    while queue:
        node = queue.popleft()
        seen += 1
        for target in outgoing[node]:
            incoming[target] -= 1
            if incoming[target] == 0:
                queue.append(target)
    return seen == len(nodes)


def _weakly_connected_components(nodes, edges):
    adj = defaultdict(set)
    for source, target in edges:
        if source in nodes and target in nodes:
            adj[source].add(target)
            adj[target].add(source)
    remaining = set(nodes)
    components = []
    while remaining:
        start = next(iter(remaining))
        stack = [start]
        component = set()
        while stack:
            node = stack.pop()
            if node in component:
                continue
            component.add(node)
            stack.extend(adj[node] - component)
        remaining -= component
        components.append(component)
    return components


def diagram(graph, today=None):
    del today
    users = []
    tasks = {}
    meetings = []
    for key, data in graph.nodes.items():
        if data["kind"] == "user":
            users.append((key, data))
        elif data["kind"] == "task":
            tasks[key] = data
        elif data["kind"] == "meeting":
            meetings.append((key, data))

    leads = [(key, data) for key, data in users if data.get("permission") in LEAD_RANK]
    employees = [(key, data) for key, data in users if data.get("permission") not in LEAD_RANK]
    lead_ids = {key for key, _data in leads}
    org_lead = min(leads, key=lambda item: LEAD_RANK[item[1].get("permission", "user")])[0] if leads else ""

    children = {}
    for key, data in tasks.items():
        parent = node_id("task", data.get("parent_id"))
        if parent in tasks:
            children.setdefault(parent, []).append(key)
    workflow_roots = [key for key, data in tasks.items() if not data.get("parent_id") and children.get(key)]
    workflow_ids = set(workflow_roots)

    def role_of(key):
        if key in workflow_ids:
            return "workflow"
        parent = node_id("task", tasks[key].get("parent_id"))
        if parent in workflow_ids:
            return "task"
        if parent in tasks:
            return "subtask"
        return "task"

    shown_tasks = {key for key in tasks if role_of(key) != "workflow"}
    pillars_of = {}
    for key, data in tasks.items():
        owner = node_id("user", data.get("owner_id"))
        if owner and data.get("pillar"):
            pillars_of.setdefault(owner, set()).add(data["pillar"])

    meeting_users = {}
    for relation in ("attends", "facilitates"):
        for source, target in graph.edges_by(relation):
            if source in lead_ids or source in {key for key, _data in employees}:
                meeting_users.setdefault(target, set()).add(source)

    def affinity(lead, employee):
        score = 0
        shared = pillars_of.get(lead, set()) & pillars_of.get(employee, set())
        score += 2 * len(shared)
        for people in meeting_users.values():
            if lead in people and employee in people:
                score += 3
        return score

    supervisor = {}
    for employee, _data in employees:
        best = ""
        best_score = 0
        for lead, _lead_data in leads:
            score = affinity(lead, employee)
            if score > best_score:
                best, best_score = lead, score
        supervisor[employee] = best or org_lead

    precedes = [(source, target) for source, target in graph.edges_by("precedes") if source in tasks and target in tasks]
    nodes = []
    edges = []
    seen_edges = set()

    def add_card(key, kind, label, sub, sort, tone):
        nodes.append({
            "id": key, "kind": kind, "label": label, "ref": key.split(":", 1)[-1],
            "sub": sub, "column": kind, "sort": sort, "tone": tone,
        })

    def add_edge(source, target, relation, label):
        if not source or not target or source == target:
            return
        key = (source, target, relation)
        if key in seen_edges:
            return
        seen_edges.add(key)
        edges.append({"source": source, "target": target, "relation": relation, "label": label, **STRUCTURE_EDGES[relation]})

    for key, data in sorted(leads, key=lambda item: LEAD_RANK[item[1].get("permission", "user")]):
        add_card(key, "lead", data["label"], data.get("role") or "Lead", (LEAD_RANK[data.get("permission", "user")],), "lead")
    for key, data in employees:
        lead = supervisor.get(key, "")
        lead_name = graph.nodes[lead]["label"] if lead in graph else ""
        add_card(key, "employee", data["label"], data.get("role") or "Employee", (lead_name.lower(), data["label"].split()[-1].lower()), "employee")
        add_edge(lead, key, "supervises", "Has an employee")

    for key, data in meetings:
        add_card(key, "meeting", data["label"], _pretty_date(data.get("when", "")), (data.get("when") or "9999", data["label"].lower()), "meeting")
    for meeting, people in meeting_users.items():
        for person in people:
            add_edge(person, meeting, "has_meeting", "Has a meeting")

    for root in workflow_roots:
        steps = [key for key in children.get(root, []) if role_of(key) == "task"]
        ordered = _topo_sort(steps, precedes)
        label = tasks[root]["label"]
        add_card(f"workflow:{tasks[root]['ref']}", "workflow", label, f"{len(ordered)} tasks", (label.lower(),), "workflow")
        workflow_key = f"workflow:{tasks[root]['ref']}"
        owner = node_id("user", tasks[root].get("owner_id"))
        if owner:
            add_edge(owner, workflow_key, "owns", "Has a workflow")
        for index, step in enumerate(ordered, start=1):
            add_edge(workflow_key, step, "step", f"Step {index}")

    for key, data in tasks.items():
        role = role_of(key)
        if role == "workflow":
            continue
        parent = node_id("task", data.get("parent_id"))
        parent_name = tasks[parent]["label"] if parent in tasks else ""
        if role == "subtask":
            add_card(key, "subtask", data["label"], parent_name, (parent_name.lower(), data["label"].lower()), "subtask")
            if parent in shown_tasks:
                add_edge(parent, key, "subtask", "Has a subtask")
        else:
            workflow_name = tasks[parent]["label"] if parent in workflow_ids else ""
            add_card(key, "task", data["label"], workflow_name or data.get("pillar") or "", ((workflow_name or "zzz").lower(), data.get("planned_start") or "9999", data["label"].lower()), "task")
        owner = node_id("user", data.get("owner_id"))
        if owner:
            add_edge(owner, key, "owns", "Has a task")

    for source, target in precedes:
        if source in shown_tasks and target in shown_tasks:
            add_edge(source, target, "precedes", "Must finish first")

    for source, target in graph.edges_by("about"):
        if target in workflow_ids:
            steps = [key for key in children.get(target, []) if role_of(key) == "task"]
            for step in steps:
                add_edge(source, step, "about", "Has a task")
        elif target in shown_tasks:
            add_edge(source, target, "about", "Has a task")

    labels = {
        "lead": "Leads",
        "employee": "Employees",
        "meeting": "Meetings",
        "workflow": "Workflows",
        "task": "Tasks",
        "subtask": "Subtasks",
    }
    grouped = {}
    for node in nodes:
        grouped.setdefault(node["kind"], []).append(node)
    columns = []
    ordered_nodes = []
    for kind in ("lead", "employee", "meeting", "workflow", "task", "subtask"):
        members = grouped.get(kind)
        if not members:
            continue
        _chunk(columns, kind, labels[kind], members)
        ordered_nodes.extend(members)

    dep_nodes = {key for key in tasks if role_of(key) != "workflow"}
    dep_edges = []
    for edge in edges:
        if edge["relation"] == "precedes":
            dep_edges.append((edge["source"], edge["target"]))
        elif edge["relation"] == "subtask":
            dep_edges.append((edge["target"], edge["source"]))
    acyclic = _is_dag(dep_nodes, dep_edges) if dep_nodes else True
    groups = sum(1 for component in _weakly_connected_components(dep_nodes, dep_edges) if len(component) > 1)
    possible = max(len(ordered_nodes) * (len(ordered_nodes) - 1), 1)
    return {
        "stats": {
            "nodes": len(ordered_nodes),
            "edges": len(edges),
            "dag": acyclic,
            "dependencyGroups": groups,
            "workflows": len(workflow_roots),
            "density": round(len(edges) / possible, 4),
            "message": "Neo4j reports a valid graph." if acyclic else "Neo4j found a cycle in the task dependencies.",
        },
        "columns": columns,
        "nodes": ordered_nodes,
        "edges": edges,
    }


def _undirected_adj(graph):
    adj = {key: set() for key in graph.nodes}
    for edge in graph.edges:
        adj[edge["source"]].add(edge["target"])
        adj[edge["target"]].add(edge["source"])
    return adj


def _degree_centrality(adj):
    n = len(adj)
    if n <= 1:
        return {key: 0.0 for key in adj}
    return {key: len(neighbors) / (n - 1) for key, neighbors in adj.items()}


def _betweenness_centrality(adj):
    scores = {key: 0.0 for key in adj}
    nodes = list(adj)
    for source in nodes:
        stack = []
        pred = {key: [] for key in nodes}
        sigma = {key: 0 for key in nodes}
        dist = {key: -1 for key in nodes}
        sigma[source] = 1
        dist[source] = 0
        queue = deque([source])
        while queue:
            vertex = queue.popleft()
            stack.append(vertex)
            for neighbor in adj[vertex]:
                if dist[neighbor] < 0:
                    queue.append(neighbor)
                    dist[neighbor] = dist[vertex] + 1
                if dist[neighbor] == dist[vertex] + 1:
                    sigma[neighbor] += sigma[vertex]
                    pred[neighbor].append(vertex)
        delta = {key: 0.0 for key in nodes}
        while stack:
            vertex = stack.pop()
            for parent in pred[vertex]:
                if sigma[vertex]:
                    delta[parent] += (sigma[parent] / sigma[vertex]) * (1 + delta[vertex])
            if vertex != source:
                scores[vertex] += delta[vertex]
    scale = 1 / ((len(nodes) - 1) * (len(nodes) - 2)) if len(nodes) > 2 else 1.0
    return {key: value * scale for key, value in scores.items()}


def _pagerank(nodes, directed_edges, alpha=0.85, iterations=40):
    if not nodes:
        return {}
    outgoing = defaultdict(list)
    for source, target in directed_edges:
        if source in nodes and target in nodes and source != target:
            outgoing[source].append(target)
    n = len(nodes)
    rank = {key: 1 / n for key in nodes}
    dangling = [key for key in nodes if not outgoing[key]]
    for _ in range(iterations):
        dangling_sum = sum(rank[key] for key in dangling)
        nxt = {key: (1 - alpha) / n + alpha * dangling_sum / n for key in nodes}
        for source, targets in outgoing.items():
            if not targets:
                continue
            share = alpha * rank[source] / len(targets)
            for target in targets:
                nxt[target] += share
        rank = nxt
    return rank


def _label_propagation(adj, rounds=20):
    labels = {key: index for index, key in enumerate(adj)}
    nodes = list(adj)
    for _ in range(rounds):
        changed = False
        for node in nodes:
            if not adj[node]:
                continue
            votes = defaultdict(int)
            for neighbor in adj[node]:
                votes[labels[neighbor]] += 1
            best = max(votes.items(), key=lambda item: (item[1], -item[0]))[0]
            if best != labels[node]:
                labels[node] = best
                changed = True
        if not changed:
            break
    communities = defaultdict(set)
    for node, label in labels.items():
        communities[label].add(node)
    return list(communities.values())


def _connected_components(adj):
    remaining = set(adj)
    components = []
    while remaining:
        start = next(iter(remaining))
        stack = [start]
        component = set()
        while stack:
            node = stack.pop()
            if node in component:
                continue
            component.add(node)
            stack.extend(adj[node] - component)
        remaining -= component
        components.append(component)
    return components


def _articulation_points(adj):
    if len(adj) < 3:
        return []
    time = 0
    disc = {}
    low = {}
    parent = {}
    points = set()

    def visit(node):
        nonlocal time
        children = 0
        disc[node] = low[node] = time
        time += 1
        for neighbor in adj[node]:
            if neighbor not in disc:
                parent[neighbor] = node
                children += 1
                visit(neighbor)
                low[node] = min(low[node], low[neighbor])
                if parent.get(node) is None and children > 1:
                    points.add(node)
                if parent.get(node) is not None and low[neighbor] >= disc[node]:
                    points.add(node)
            elif neighbor != parent.get(node):
                low[node] = min(low[node], disc[neighbor])

    for node in adj:
        if node not in disc:
            parent[node] = None
            visit(node)
    return list(points)


def _average_clustering(adj):
    if not adj:
        return 0.0
    total = 0.0
    for node, neighbors in adj.items():
        degree = len(neighbors)
        if degree < 2:
            continue
        links = 0
        neighbor_list = list(neighbors)
        for index, left in enumerate(neighbor_list):
            for right in neighbor_list[index + 1:]:
                if right in adj[left]:
                    links += 1
        total += (2 * links) / (degree * (degree - 1))
    return total / len(adj)


def _shortest_path_stats(adj, component):
    if len(component) <= 1:
        return None, None
    nodes = list(component)
    total = 0
    count = 0
    diameter = 0
    for source in nodes:
        dist = {source: 0}
        queue = deque([source])
        while queue:
            node = queue.popleft()
            for neighbor in adj[node]:
                if neighbor in component and neighbor not in dist:
                    dist[neighbor] = dist[node] + 1
                    queue.append(neighbor)
        if len(dist) != len(component):
            return None, None
        farthest = max(dist.values())
        diameter = max(diameter, farthest)
        for target, distance in dist.items():
            if target != source:
                total += distance
                count += 1
    return (round(total / count, 2) if count else None), diameter


def _dag_longest_path(nodes, edges):
    if not _is_dag(nodes, edges):
        return None
    outgoing = defaultdict(list)
    incoming = {key: 0 for key in nodes}
    for source, target in edges:
        if source in nodes and target in nodes:
            outgoing[source].append(target)
            incoming[target] += 1
    order = []
    queue = deque(key for key, count in incoming.items() if count == 0)
    while queue:
        node = queue.popleft()
        order.append(node)
        for target in outgoing[node]:
            incoming[target] -= 1
            if incoming[target] == 0:
                queue.append(target)
    dist = {key: 0 for key in nodes}
    pred = {key: None for key in nodes}
    for node in order:
        for target in outgoing[node]:
            if dist[node] + 1 > dist[target]:
                dist[target] = dist[node] + 1
                pred[target] = node
    end = max(nodes, key=lambda key: dist[key]) if nodes else None
    if end is None or dist[end] <= 0:
        return []
    path = []
    cursor = end
    while cursor is not None:
        path.append(cursor)
        cursor = pred[cursor]
    path.reverse()
    return path


def _find_cycle(nodes, edges):
    outgoing = defaultdict(list)
    for source, target in edges:
        if source in nodes and target in nodes:
            outgoing[source].append(target)
    color = {key: 0 for key in nodes}
    parent = {key: None for key in nodes}
    cycle_start = None
    cycle_end = None

    def visit(node):
        nonlocal cycle_start, cycle_end
        color[node] = 1
        for target in outgoing[node]:
            if color[target] == 0:
                parent[target] = node
                if visit(target):
                    return True
            elif color[target] == 1:
                cycle_start = target
                cycle_end = node
                return True
        color[node] = 2
        return False

    for node in nodes:
        if color[node] == 0 and visit(node):
            break
    if cycle_start is None:
        return []
    path = [cycle_start]
    cursor = cycle_end
    while cursor != cycle_start and cursor is not None:
        path.append(cursor)
        cursor = parent[cursor]
    path.reverse()
    return path


def _ranked(graph, scores, limit=6, kinds=("user", "task", "meeting")):
    ranked = []
    for key, score in scores.items():
        value = float(score)
        if value <= 0 or key not in graph:
            continue
        if graph.nodes[key].get("kind") not in kinds:
            continue
        ranked.append(graph.public(key) | {"score": round(value, 4)})
    ranked.sort(key=lambda item: (-item["score"], item["label"].lower()))
    return ranked[:limit]


def analytics(graph):
    adj = _undirected_adj(graph)
    node_count = len(adj)
    components = sorted(_connected_components(adj), key=len, reverse=True) if node_count else []
    largest = components[0] if components else set()
    average_distance, diameter = _shortest_path_stats(adj, largest) if largest else (None, None)

    degree = _degree_centrality(adj)
    betweenness = _betweenness_centrality(adj) if node_count > 1 else {key: 0.0 for key in adj}
    directed_edges = [(edge["source"], edge["target"]) for edge in graph.edges]
    pagerank = _pagerank(set(graph.nodes), directed_edges)

    communities = []
    if any(adj.values()):
        groups = [group for group in _label_propagation(adj) if len(group) > 1]
        groups.sort(key=len, reverse=True)
        for index, group in enumerate(groups[:5]):
            members = [graph.public(key) for key in group]
            members.sort(key=lambda item: (item["kind"], item["label"].lower()))
            communities.append({
                "id": index + 1,
                "size": len(group),
                "members": members[:8],
                "more": max(0, len(group) - 8),
            })

    bridges = []
    if node_count > 2:
        for key in _articulation_points(adj):
            if graph.nodes[key].get("kind") not in {"user", "task", "meeting"}:
                continue
            bridges.append(graph.public(key) | {"links": len(adj[key])})
        bridges.sort(key=lambda item: (-item["links"], item["label"].lower()))
        bridges = bridges[:8]

    tasks = [key for key, data in graph.nodes.items() if data.get("kind") == "task"]
    task_set = set(tasks)
    dep_edges = [(source, target) for source, target in graph.edges_by("precedes") if source in task_set and target in task_set]
    acyclic = _is_dag(task_set, dep_edges)
    chain = []
    cycle = []
    if acyclic and dep_edges:
        longest = _dag_longest_path(task_set, dep_edges)
        if longest and len(longest) > 1:
            chain = [graph.public(key) for key in longest]
    elif not acyclic:
        loop = _find_cycle(task_set, dep_edges)
        cycle = [graph.public(key) for key in loop]

    isolates = []
    for key, neighbors in adj.items():
        if neighbors:
            continue
        if graph.nodes[key].get("kind") not in {"user", "task", "meeting"}:
            continue
        isolates.append(graph.public(key))
        if len(isolates) == 8:
            break
    isolates.sort(key=lambda item: item["label"].lower())

    edge_count_undirected = sum(len(neighbors) for neighbors in adj.values()) // 2
    density = 0 if node_count <= 1 else round((2 * edge_count_undirected) / (node_count * (node_count - 1)), 4)

    return {
        "overview": {
            "nodes": node_count,
            "edges": graph.number_of_edges(),
            "density": density,
            "components": len(components),
            "largestComponent": len(components[0]) if components else 0,
            "isolates": sum(1 for neighbors in adj.values() if not neighbors),
            "clustering": round(_average_clustering(adj), 4) if node_count else 0,
            "averageDistance": average_distance,
            "diameter": diameter,
            "dependenciesAcyclic": acyclic,
        },
        "degree": _ranked(graph, degree),
        "betweenness": _ranked(graph, betweenness),
        "pagerank": _ranked(graph, pagerank),
        "bridges": bridges,
        "communities": communities,
        "criticalChain": chain,
        "dependencyCycle": cycle,
        "isolates": isolates,
    }


def fixture_snapshot():
    """Tiny graph used by unit tests (no Neo4j required)."""
    nodes = {
        "user:u1": {"id": "user:u1", "kind": "user", "label": "Ada", "ref": "u1"},
        "user:u2": {"id": "user:u2", "kind": "user", "label": "Ben", "ref": "u2"},
        "task:t1": {"id": "task:t1", "kind": "task", "label": "Survey", "ref": "t1"},
        "task:t2": {"id": "task:t2", "kind": "task", "label": "Install", "ref": "t2"},
        "task:t3": {"id": "task:t3", "kind": "task", "label": "Train", "ref": "t3"},
        "meeting:m1": {"id": "meeting:m1", "kind": "meeting", "label": "Kickoff", "ref": "m1"},
    }
    edges = [
        {"source": "user:u1", "target": "task:t1", "relation": "owns"},
        {"source": "user:u1", "target": "task:t2", "relation": "owns"},
        {"source": "user:u2", "target": "task:t3", "relation": "owns"},
        {"source": "task:t1", "target": "task:t2", "relation": "precedes"},
        {"source": "task:t2", "target": "task:t3", "relation": "precedes"},
        {"source": "user:u1", "target": "meeting:m1", "relation": "facilitates"},
        {"source": "meeting:m1", "target": "task:t2", "relation": "about"},
    ]
    return Snapshot(nodes, edges)


def refresh_from_postgres(driver, database_url):
    with psycopg.connect(database_url, row_factory=dict_row) as connection:
        nodes, edges = collect_graph(connection)
    sync_neo4j_plain(driver, nodes, edges)
    return load_snapshot(driver)


def main():
    command = sys.argv[1] if len(sys.argv) > 1 else "summary"
    if command == "fixture-analytics":
        print(json.dumps(analytics(fixture_snapshot())))
        return 0

    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        print(json.dumps({"error": "DATABASE_URL is not set."}))
        return 1

    driver = neo4j_driver()
    try:
        driver.verify_connectivity()
        graph = refresh_from_postgres(driver, database_url)
        if command == "summary":
            payload = summary(graph)
        elif command == "focus":
            payload = focus(graph, sys.argv[2])
        elif command == "path":
            payload = path_between_cypher(driver, sys.argv[2], sys.argv[3])
        elif command == "diagram":
            payload = diagram(graph)
        elif command == "analytics":
            payload = analytics(graph)
        else:
            payload = {"error": "Unknown graph command."}
    except KeyError:
        payload = {"error": "That record is not in the graph."}
    except Exception as exc:  # noqa: BLE001 - surface driver/DB errors to the API
        payload = {"error": str(exc) or "The link graph failed."}
    finally:
        driver.close()

    print(json.dumps(payload))
    return 0 if "error" not in payload else 1


if __name__ == "__main__":
    raise SystemExit(main())
