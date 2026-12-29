from collections import Counter, defaultdict
import io
import json
import sys

import xlsxwriter

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def safe_cell(value):
    """Neutralize spreadsheet formula injection while preserving numbers and booleans."""
    if value is None:
        return ""
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return value
    text = str(value)
    if text.startswith(FORMULA_PREFIXES):
        return "'" + text
    return text


def build_formats(workbook):
    base = {"font_name": "Calibri", "font_size": 10, "valign": "vcenter"}
    return {
        "title": workbook.add_format(
            {
                **base,
                "bold": True,
                "font_size": 16,
                "font_color": "#FFFFFF",
                "bg_color": "#0F172A",
                "align": "left",
                "left": 1,
                "right": 1,
                "top": 1,
                "bottom": 2,
                "bottom_color": "#C81E27",
                "indent": 1,
            }
        ),
        "subtitle": workbook.add_format(
            {
                **base,
                "font_size": 9.5,
                "font_color": "#475569",
                "bg_color": "#F1F5F9",
                "border": 1,
                "border_color": "#CBD5E1",
                "indent": 1,
            }
        ),
        "meta_key": workbook.add_format(
            {
                **base,
                "bold": True,
                "font_size": 9,
                "font_color": "#334155",
                "bg_color": "#F8FAFC",
                "border": 1,
                "border_color": "#E2E8F0",
            }
        ),
        "meta_val": workbook.add_format(
            {
                **base,
                "font_size": 9,
                "font_color": "#0F172A",
                "bg_color": "#FFFFFF",
                "border": 1,
                "border_color": "#E2E8F0",
            }
        ),
        "section": workbook.add_format(
            {
                **base,
                "bold": True,
                "font_size": 11,
                "font_color": "#0F172A",
                "bg_color": "#E2E8F0",
                "border": 1,
                "border_color": "#CBD5E1",
                "indent": 1,
            }
        ),
        "header": workbook.add_format(
            {
                **base,
                "bold": True,
                "font_size": 9.5,
                "font_color": "#FFFFFF",
                "bg_color": "#1E293B",
                "border": 1,
                "border_color": "#0F172A",
                "align": "center",
                "text_wrap": True,
            }
        ),
        "header_left": workbook.add_format(
            {
                **base,
                "bold": True,
                "font_size": 9.5,
                "font_color": "#FFFFFF",
                "bg_color": "#1E293B",
                "border": 1,
                "border_color": "#0F172A",
                "align": "left",
                "text_wrap": True,
            }
        ),
        "text": workbook.add_format({**base, "border": 1, "border_color": "#E2E8F0", "font_color": "#0F172A"}),
        "text_alt": workbook.add_format(
            {**base, "border": 1, "border_color": "#E2E8F0", "bg_color": "#F8FAFC", "font_color": "#0F172A"}
        ),
        "wrap": workbook.add_format(
            {**base, "border": 1, "border_color": "#E2E8F0", "text_wrap": True, "valign": "top", "font_color": "#1E293B"}
        ),
        "wrap_alt": workbook.add_format(
            {
                **base,
                "border": 1,
                "border_color": "#E2E8F0",
                "bg_color": "#F8FAFC",
                "text_wrap": True,
                "valign": "top",
                "font_color": "#1E293B",
            }
        ),
        "num": workbook.add_format(
            {**base, "border": 1, "border_color": "#E2E8F0", "num_format": "#,##0", "align": "center"}
        ),
        "num_alt": workbook.add_format(
            {
                **base,
                "border": 1,
                "border_color": "#E2E8F0",
                "bg_color": "#F8FAFC",
                "num_format": "#,##0",
                "align": "center",
            }
        ),
        "pct": workbook.add_format(
            {**base, "border": 1, "border_color": "#E2E8F0", "num_format": "0.0%", "align": "center"}
        ),
        "pct_alt": workbook.add_format(
            {
                **base,
                "border": 1,
                "border_color": "#E2E8F0",
                "bg_color": "#F8FAFC",
                "num_format": "0.0%",
                "align": "center",
            }
        ),
        "bold_text": workbook.add_format(
            {**base, "bold": True, "border": 1, "border_color": "#E2E8F0", "font_color": "#0F172A"}
        ),
        "bold_alt": workbook.add_format(
            {**base, "bold": True, "border": 1, "border_color": "#E2E8F0", "bg_color": "#F8FAFC", "font_color": "#0F172A"}
        ),
        # Status pill cell formats
        "status_open": workbook.add_format(
            {**base, "bold": True, "border": 1, "border_color": "#BFDBFE", "bg_color": "#EFF6FF", "font_color": "#1D4ED8", "align": "center"}
        ),
        "status_hold": workbook.add_format(
            {**base, "bold": True, "border": 1, "border_color": "#FDE68A", "bg_color": "#FFFBEB", "font_color": "#B45309", "align": "center"}
        ),
        "status_resolved": workbook.add_format(
            {**base, "bold": True, "border": 1, "border_color": "#A7F3D0", "bg_color": "#ECFDF5", "font_color": "#047857", "align": "center"}
        ),
        "status_cancelled": workbook.add_format(
            {**base, "bold": True, "border": 1, "border_color": "#CBD5E1", "bg_color": "#F1F5F9", "font_color": "#475569", "align": "center"}
        ),
        "status_esc": workbook.add_format(
            {**base, "bold": True, "border": 1, "border_color": "#FECACA", "bg_color": "#FEF2F2", "font_color": "#B91C1C", "align": "center"}
        ),
        # KPI Cards on Analytics tab
        "kpi_label": workbook.add_format(
            {
                **base,
                "bold": True,
                "font_size": 8.5,
                "font_color": "#64748B",
                "bg_color": "#F8FAFC",
                "top": 1,
                "left": 1,
                "right": 1,
                "border_color": "#CBD5E1",
                "align": "center",
            }
        ),
        "kpi_val_neutral": workbook.add_format(
            {**base, "bold": True, "font_size": 16, "font_color": "#0F172A", "bg_color": "#FFFFFF", "bottom": 2, "left": 1, "right": 1, "bottom_color": "#0F172A", "border_color": "#CBD5E1", "align": "center", "num_format": "#,##0"}
        ),
        "kpi_val_blue": workbook.add_format(
            {**base, "bold": True, "font_size": 16, "font_color": "#1D4ED8", "bg_color": "#EFF6FF", "bottom": 2, "left": 1, "right": 1, "bottom_color": "#2563EB", "border_color": "#BFDBFE", "align": "center", "num_format": "#,##0"}
        ),
        "kpi_val_amber": workbook.add_format(
            {**base, "bold": True, "font_size": 16, "font_color": "#B45309", "bg_color": "#FFFBEB", "bottom": 2, "left": 1, "right": 1, "bottom_color": "#D97706", "border_color": "#FDE68A", "align": "center", "num_format": "#,##0"}
        ),
        "kpi_val_green": workbook.add_format(
            {**base, "bold": True, "font_size": 16, "font_color": "#047857", "bg_color": "#ECFDF5", "bottom": 2, "left": 1, "right": 1, "bottom_color": "#059669", "border_color": "#A7F3D0", "align": "center", "num_format": "#,##0"}
        ),
        "kpi_val_red": workbook.add_format(
            {**base, "bold": True, "font_size": 16, "font_color": "#B91C1C", "bg_color": "#FEF2F2", "bottom": 2, "left": 1, "right": 1, "bottom_color": "#C81E27", "border_color": "#FECACA", "align": "center", "num_format": "#,##0"}
        ),
        "kpi_val_pct": workbook.add_format(
            {**base, "bold": True, "font_size": 16, "font_color": "#4F46E5", "bg_color": "#EEF2FF", "bottom": 2, "left": 1, "right": 1, "bottom_color": "#4F46E5", "border_color": "#C7D2FE", "align": "center", "num_format": "0.0%"}
        ),
    }


def get_status_format(status_text, formats, fallback_fmt):
    s = str(status_text or "").strip().lower()
    if s == "open":
        return formats["status_open"]
    if s == "hold":
        return formats["status_hold"]
    if s == "resolved":
        return formats["status_resolved"]
    if s == "cancelled":
        return formats["status_cancelled"]
    if "not resolved" in s or "escalat" in s:
        return formats["status_esc"]
    return fallback_fmt


def write_tickets_sheet(workbook, payload, raw_tickets, formats):
    ws = workbook.add_worksheet("Tickets")
    ws.set_zoom(90)
    ws.hide_gridlines(2)

    columns = [
        ("Ticket ID", 20),
        ("Site Area", 14),
        ("Service Type", 16),
        ("Service Name", 18),
        ("Location", 18),
        ("Status", 13),
        ("Requested By", 22),
        ("Assigned To", 20),
        ("Assignee Email", 24),
        ("Escalation Level", 11),
        ("Escalated", 10),
        ("Reopen Count", 11),
        ("Created Date", 14),
        ("Created On", 20),
        ("Last Updated", 20),
        ("User Remarks", 30),
        ("Service / Resolution Remark", 30),
        ("Pending Status", 15),
        ("Pending Remark", 26),
    ]
    last_col = len(columns) - 1

    for idx, (_label, width) in enumerate(columns):
        ws.set_column(idx, idx, width)

    ws.set_row(0, 32)
    ws.set_row(1, 20)
    ws.merge_range(0, 0, 0, last_col, "MY COMPLAIN — Detailed Tickets Report", formats["title"])
    ws.merge_range(
        1, 0, 1, last_col,
        safe_cell(payload.get("subtitle", "Lloyds Metals & Energy Ltd. — Integrated Service Management")),
        formats["subtitle"],
    )

    meta_items = payload.get("metaRows", [])
    meta_summary = "   |   ".join(
        f"{item.get('label', '')}: {item.get('value', '')}" for item in meta_items[:2]
    )
    meta_summary = f"{meta_summary}   |   Total Tickets: {len(raw_tickets)}" if meta_summary else f"Total Tickets: {len(raw_tickets)}"
    ws.set_row(2, 19)
    ws.merge_range(2, 0, 2, last_col, safe_cell(meta_summary), formats["meta_val"])

    header_row = 4
    ws.set_row(header_row, 28)
    for col, (label, _w) in enumerate(columns):
        ws.write_string(header_row, col, label, formats["header"])

    for i, item in enumerate(raw_tickets):
        r = header_row + 1 + i
        alt = i % 2 == 1
        t_fmt = formats["text_alt"] if alt else formats["text"]
        b_fmt = formats["bold_alt"] if alt else formats["bold_text"]
        n_fmt = formats["num_alt"] if alt else formats["num"]
        w_fmt = formats["wrap_alt"] if alt else formats["wrap"]

        status_val = item.get("status", "-")
        is_esc = str(item.get("isEscalated", "No"))
        assigned = item.get("assignedPerson") or "In queue"
        if assigned == "-":
            assigned = "In queue"

        ws.write_string(r, 0, safe_cell(item.get("ticketNumber", "-")), b_fmt)
        ws.write_string(r, 1, safe_cell(item.get("siteArea", "-")), t_fmt)
        ws.write_string(r, 2, safe_cell(item.get("serviceType", "-")), t_fmt)
        ws.write_string(r, 3, safe_cell(item.get("serviceName", "-")), t_fmt)
        ws.write_string(r, 4, safe_cell(item.get("locationName", "-")), t_fmt)
        ws.write_string(r, 5, safe_cell(status_val), get_status_format(status_val, formats, t_fmt))
        ws.write_string(r, 6, safe_cell(item.get("requestedBy", "-")), t_fmt)
        ws.write_string(r, 7, safe_cell(assigned), t_fmt)
        ws.write_string(r, 8, safe_cell(item.get("assignedEmail", "-")), t_fmt)
        ws.write_number(r, 9, int(item.get("escalationLevel", 0) or 0), n_fmt)
        ws.write_string(r, 10, safe_cell(is_esc), formats["status_esc"] if is_esc == "Yes" else t_fmt)
        ws.write_number(r, 11, int(item.get("reopenCount", 0) or 0), n_fmt)
        ws.write_string(r, 12, safe_cell(item.get("createdDate", "-")), t_fmt)
        ws.write_string(r, 13, safe_cell(item.get("createdAt", "-")), t_fmt)
        ws.write_string(r, 14, safe_cell(item.get("updatedAt", "-")), t_fmt)
        ws.write_string(r, 15, safe_cell(item.get("remarks", "-")), w_fmt)
        ws.write_string(r, 16, safe_cell(item.get("adminRemark", "-")), w_fmt)
        ws.write_string(r, 17, safe_cell(item.get("pendingServiceStatus", "-")), t_fmt)
        ws.write_string(r, 18, safe_cell(item.get("pendingServiceRemark", "-")), w_fmt)

    ws.freeze_panes(header_row + 1, 0)
    if raw_tickets:
        ws.autofilter(header_row, 0, header_row + len(raw_tickets), last_col)


def write_simple_table(ws, start_row, start_col, title, headers, rows, formats, pct_cols=()):
    ws.set_row(start_row, 22)
    ws.merge_range(start_row, start_col, start_row, start_col + len(headers) - 1, safe_cell(title), formats["section"])
    h_row = start_row + 1
    ws.set_row(h_row, 24)
    for c, h in enumerate(headers):
        ws.write_string(h_row, start_col + c, safe_cell(h), formats["header_left"] if c == 0 else formats["header"])

    r = h_row + 1
    for i, vals in enumerate(rows):
        alt = i % 2 == 1
        for c, v in enumerate(vals):
            if c in pct_cols:
                ws.write_number(r, start_col + c, float(v or 0), formats["pct_alt"] if alt else formats["pct"])
            elif isinstance(v, (int, float)) and not isinstance(v, bool):
                ws.write_number(r, start_col + c, v, formats["num_alt"] if alt else formats["num"])
            else:
                ws.write_string(r, start_col + c, safe_cell(v), formats["text_alt"] if alt else formats["text"])
        r += 1
    return h_row, r - 1


def write_analytics_sheet(workbook, payload, raw_tickets, formats):
    ws = workbook.add_worksheet("Analytics")
    ws.set_zoom(90)
    ws.hide_gridlines(2)

    widths = [24, 11, 10, 10, 11, 11, 11, 11, 12]
    for col, w in enumerate(widths):
        ws.set_column(col, col, w)

    ws.set_row(0, 32)
    ws.set_row(1, 20)
    ws.merge_range(0, 0, 0, 8, "MY COMPLAIN — Ticket Analytics Dashboard", formats["title"])
    ws.merge_range(
        1, 0, 1, 8,
        safe_cell(payload.get("subtitle", "Summary insights derived from the Tickets sheet")),
        formats["subtitle"],
    )

    # Derive live metrics directly from rawTicketRows so Analytics always matches Tickets tab 100%
    total = len(raw_tickets)
    status_counts = Counter(str(t.get("status", "Unknown")) for t in raw_tickets)
    open_c = status_counts.get("Open", 0)
    hold_c = status_counts.get("Hold", 0)
    res_c = status_counts.get("Resolved", 0)
    can_c = status_counts.get("Cancelled", 0)
    esc_c = sum(1 for t in raw_tickets if str(t.get("isEscalated")) == "Yes" or int(t.get("escalationLevel", 0) or 0) > 0)
    res_rate = (res_c / total) if total else 0.0

    # KPI Row
    kpi_defs = [
        ("TOTAL TICKETS", total, "kpi_val_neutral"),
        ("OPEN", open_c, "kpi_val_blue"),
        ("HOLD", hold_c, "kpi_val_amber"),
        ("RESOLVED", res_c, "kpi_val_green"),
        ("CANCELLED", can_c, "kpi_val_neutral"),
        ("ESCALATED", esc_c, "kpi_val_red"),
        ("RESOLUTION %", res_rate, "kpi_val_pct"),
    ]
    ws.set_row(3, 18)
    ws.set_row(4, 30)
    for idx, (label, value, fmt_key) in enumerate(kpi_defs):
        col = idx
        ws.write_string(3, col, label, formats["kpi_label"])
        ws.write_number(4, col, value, formats[fmt_key])

    # 1. Status Breakdown Table + Bar Chart
    status_rows = [
        ["Open", open_c, (open_c / total) if total else 0.0],
        ["Hold", hold_c, (hold_c / total) if total else 0.0],
        ["Resolved", res_c, (res_c / total) if total else 0.0],
        ["Cancelled", can_c, (can_c / total) if total else 0.0],
        ["Escalated", esc_c, (esc_c / total) if total else 0.0],
    ]
    st_hdr, st_end = write_simple_table(
        ws, 6, 0, "Status Breakdown", ["Status", "Count", "Share"], status_rows, formats, pct_cols=(2,)
    )

    status_chart = workbook.add_chart({"type": "column"})
    status_chart.add_series(
        {
            "name": "Tickets",
            "categories": ["Analytics", st_hdr + 1, 0, st_end, 0],
            "values": ["Analytics", st_hdr + 1, 1, st_end, 1],
            "points": [
                {"fill": {"color": "#2563EB"}},
                {"fill": {"color": "#D97706"}},
                {"fill": {"color": "#059669"}},
                {"fill": {"color": "#64748B"}},
                {"fill": {"color": "#C81E27"}},
            ],
            "data_labels": {"value": True},
        }
    )
    status_chart.set_title({"name": "Tickets by Status"})
    status_chart.set_legend({"none": True})
    status_chart.set_size({"width": 440, "height": 230})
    ws.insert_chart(6, 4, status_chart)

    # 2. Area Breakdown Table + Chart
    area_map = defaultdict(lambda: {"total": 0, "open": 0, "hold": 0, "resolved": 0, "cancelled": 0, "escalated": 0})
    for t in raw_tickets:
        area = str(t.get("siteArea") or "Unknown")
        st = str(t.get("status") or "").lower()
        area_map[area]["total"] += 1
        if st in area_map[area]:
            area_map[area][st] += 1
        if str(t.get("isEscalated")) == "Yes" or int(t.get("escalationLevel", 0) or 0) > 0:
            area_map[area]["escalated"] += 1

    area_rows = [
        [
            area,
            d["total"],
            d["open"],
            d["hold"],
            d["resolved"],
            d["cancelled"],
            d["escalated"],
            (d["total"] / total) if total else 0.0,
        ]
        for area, d in sorted(area_map.items(), key=lambda x: (-x[1]["total"], x[0]))
    ] or [["No tickets", 0, 0, 0, 0, 0, 0, 0.0]]

    ar_hdr, ar_end = write_simple_table(
        ws,
        max(st_end + 3, 19),
        0,
        "Area-wise Breakdown",
        ["Area", "Total", "Open", "Hold", "Resolved", "Cancelled", "Escalated", "Share"],
        area_rows,
        formats,
        pct_cols=(7,),
    )

    area_chart = workbook.add_chart({"type": "bar"})
    area_chart.add_series(
        {
            "name": "Total Tickets",
            "categories": ["Analytics", ar_hdr + 1, 0, ar_end, 0],
            "values": ["Analytics", ar_hdr + 1, 1, ar_end, 1],
            "fill": {"color": "#4F46E5"},
            "data_labels": {"value": True},
        }
    )
    area_chart.set_title({"name": "Tickets by Facility Area"})
    area_chart.set_legend({"none": True})
    area_chart.set_size({"width": 520, "height": 230})
    ws.insert_chart(ar_end + 2, 0, area_chart)

    # 3. Monthly Trend Table
    monthly_items = payload.get("monthlyRows", [])
    monthly_rows = [
        [
            item.get("label", "-"),
            item.get("total", 0),
            item.get("open", 0),
            item.get("hold", 0),
            item.get("resolved", 0),
            item.get("cancelled", 0),
            item.get("escalated", 0),
            item.get("assigned", 0),
        ]
        for item in monthly_items
    ] or [["No data", 0, 0, 0, 0, 0, 0, 0]]

    m_start = ar_end + 15
    write_simple_table(
        ws,
        m_start,
        0,
        "Monthly Ticket Trend",
        ["Month", "Total", "Open", "Hold", "Resolved", "Cancelled", "Escalated", "Assigned"],
        monthly_rows,
        formats,
    )

    # 4. Top Service Categories
    svc_counts = Counter(
        f"{t.get('serviceType', '-')} / {t.get('serviceName', '-')}" for t in raw_tickets
    )
    svc_rows = [
        [svc, cnt, (cnt / total) if total else 0.0]
        for svc, cnt in svc_counts.most_common(10)
    ] or [["No data", 0, 0.0]]

    sv_start = m_start + len(monthly_rows) + 4
    write_simple_table(
        ws, sv_start, 0, "Top Service Categories", ["Category / Service", "Tickets", "Share"], svc_rows, formats, pct_cols=(2,)
    )

    # 5. Service Person Workload Summary
    wl_map = defaultdict(lambda: {"total": 0, "open": 0, "hold": 0, "resolved": 0, "escalated": 0})
    for t in raw_tickets:
        person = str(t.get("assignedPerson") or "").strip()
        if not person or person == "-":
            person = "In queue / Unassigned"
        st = str(t.get("status") or "").lower()
        wl_map[person]["total"] += 1
        if st in wl_map[person]:
            wl_map[person][st] += 1
        if str(t.get("isEscalated")) == "Yes" or int(t.get("escalationLevel", 0) or 0) > 0:
            wl_map[person]["escalated"] += 1

    wl_rows = [
        [person, d["total"], d["open"], d["hold"], d["resolved"], d["escalated"]]
        for person, d in sorted(wl_map.items(), key=lambda x: (-x[1]["total"], x[0]))
    ] or [["No data", 0, 0, 0, 0, 0]]

    write_simple_table(
        ws,
        sv_start,
        4,
        "Assignee Workload",
        ["Assignee", "Total", "Open", "Hold", "Resolved", "Escalated"],
        wl_rows,
        formats,
    )

    ws.freeze_panes(3, 0)


def build_workbook(payload):
    output = io.BytesIO()
    workbook = xlsxwriter.Workbook(output, {"in_memory": True})
    formats = build_formats(workbook)
    raw_tickets = payload.get("rawTicketRows", []) or []

    # Strictly 2 tabs: 1) Tickets (detailed), 2) Analytics
    write_tickets_sheet(workbook, payload, raw_tickets, formats)
    write_analytics_sheet(workbook, payload, raw_tickets, formats)

    workbook.close()
    return output.getvalue()


def main():
    payload = json.load(sys.stdin)
    workbook_bytes = build_workbook(payload)
    sys.stdout.buffer.write(workbook_bytes)


if __name__ == "__main__":
    main()
