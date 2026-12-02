const e=/* #__PURE__ */ Object.assign({"./python/mathlab/__init__.py":`"""Math Lab's Python side: SymPy-based calculus with checks and explanations."""\r
`,"./python/mathlab/antiderivatives.py":`"""Finding an antiderivative, with steps when the textbook rules can explain it.\r
\r
Shared by indefinite, definite, and double integrals. The variable of\r
integration is x unless given; any other letters are treated as constants.\r
"""\r
\r
import sympy\r
\r
from mathlab.checks import (\r
    check_antiderivative,\r
    check_with_constants,\r
    test_values,\r
    undefined_where_function_is_defined,\r
)\r
from mathlab.expressions import X, InputError, with_absolute_value_logs\r
from mathlab.integral_steps import MAX_STEP_COUNT, explain_integral, find_integral_rule, rule_count\r
from mathlab.integral_strategies import integrate_with_one_angle\r
from mathlab.parsing import constants_in\r
from mathlab.progress import report\r
\r
\r
class NoAntiderivative(InputError):\r
    """No antiderivative of function with respect to variable was found: a\r
    definite integral of it may still have a value, computed numerically."""\r
\r
    def __init__(self, message, function, variable):\r
        super().__init__(message)\r
        self.function = function\r
        self.variable = variable\r
\r
\r
def checked(function, antiderivative, variable):\r
    """Check an antiderivative, with test values for any constants."""\r
    return check_with_constants(\r
        lambda f, F: check_antiderivative(f, F, variable), function, antiderivative, (variable,)\r
    )\r
\r
\r
def with_absolute_values_if_needed(function, antiderivative, variable=X):\r
    """Use ln|u| instead of ln(u) where ln(u) is undefined but the function is not.\r
\r
    Returns the antiderivative to show and whether absolute values were added.\r
    """\r
    if not antiderivative.has(sympy.log):\r
        return antiderivative, False\r
    values = test_values(constants_in(function, (variable,)))\r
    if not undefined_where_function_is_defined(\r
        function.subs(values), antiderivative.subs(values), variable\r
    ):\r
        return antiderivative, False\r
    candidate = with_absolute_value_logs(antiderivative)\r
    if checked(function, candidate, variable)["status"] == "verified":\r
        return candidate, True\r
    return antiderivative, False\r
\r
\r
def find_antiderivative(function, variable=X, general=True):\r
    """Return (antiderivative, check, steps, steps_note).\r
\r
    Strategies go from the most explainable to the most powerful, reporting\r
    each one, since hard integrals can take minutes. With general=False, the\r
    slow general algorithms are skipped, for callers that have a numerical\r
    answer to fall back on.\r
    """\r
    report("Trying the textbook rules (substitution, parts, partial fractions)…")\r
    found = find_integral_rule(function, variable)\r
    if found is not None:\r
        rule, antiderivative = found\r
        antiderivative, absolute_logs = with_absolute_values_if_needed(\r
            function, antiderivative, variable\r
        )\r
        check = checked(function, antiderivative, variable)\r
        if check["status"] != "failed":\r
            if rule_count(rule) > MAX_STEP_COUNT:\r
                return antiderivative, check, [], "This solution has too many steps to show."\r
            try:\r
                steps, steps_note = explain_integral(rule, absolute_logs), None\r
            except Exception:  # Steps are extra: a failure in them must not block the answer.\r
                steps, steps_note = [], "Steps couldn't be shown for this integral."\r
            return antiderivative, check, steps, steps_note\r
    # This rewrite is written for x, the Solver's usual variable.\r
    if variable == X:\r
        report("Rewriting the trig functions in terms of one angle…")\r
        rewritten = integrate_with_one_angle(function)\r
        if rewritten is not None:\r
            antiderivative, steps = rewritten\r
            antiderivative, _ = with_absolute_values_if_needed(function, antiderivative)\r
            check = checked(function, antiderivative, variable)\r
            if check["status"] != "failed":\r
                return antiderivative, check, steps, None\r
    if not general:\r
        raise NoAntiderivative("No antiderivative was found with the textbook rules.", function, variable)\r
    report("Trying SymPy's general algorithms (Risch, Meijer G). Hard integrals can take minutes…")\r
    antiderivative = sympy.integrate(function, variable)\r
    if antiderivative.has(sympy.Integral):\r
        raise NoAntiderivative(\r
            "SymPy couldn't find an antiderivative for this function. "\r
            "Some functions have none that can be written with standard functions.",\r
            function,\r
            variable,\r
        )\r
    antiderivative, _ = with_absolute_values_if_needed(function, antiderivative, variable)\r
    return (\r
        antiderivative,\r
        checked(function, antiderivative, variable),\r
        [],\r
        "Steps aren't available: SymPy found this antiderivative with an advanced algorithm "\r
        "rather than the rules taught in calculus courses.",\r
    )\r
`,"./python/mathlab/calculus.py":`"""Calculus operations for the solver, run inside Pyodide (Python in the browser).\r
\r
The TypeScript side calls run_request() with a JSON string and gets a JSON\r
string back. SymPy does the math, every answer is checked independently\r
before it is shown, and answers come with step-by-step explanations when the\r
rules taught in calculus courses can produce them.\r
"""\r
\r
import json\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.antiderivatives import find_antiderivative\r
from mathlab.change_of_variables import change_of_variables\r
from mathlab.checks import check_derivative, check_with_constants, numeric_function, plot_value\r
from mathlab.curves import analyze_curve, parse_curve_function, trace\r
from mathlab.definite import definite_integral\r
from mathlab.directional import direction_picture, directional_derivative, number\r
from mathlab.curl_div import curl_divergence, curl_picture\r
from mathlab.divergence_theorem import divergence_theorem, flux_picture\r
from mathlab.exam import exam_check, exam_question_request, exam_solution\r
from mathlab.green import green, green_sweep\r
from mathlab.stokes import cap_picture, stokes\r
from mathlab.surfaces import surface_integral, surface_picture\r
from mathlab.line_integrals import line_integral, line_trace\r
from mathlab.optimize import constraint_picture, optimize\r
from mathlab.tangent import tangent_picture, tangent_plane\r
from mathlab.derivative_steps import derivative_with_steps\r
from mathlab.double import double_integral\r
from mathlab.expressions import X, Y, Z, T, InputError, to_latex\r
from mathlab.latex_input import latex_to_text\r
from mathlab.multivariable import parse_point, partial_derivatives, slices\r
from mathlab.parsing import constants_in, parse_function\r
from mathlab.practice import check, practice\r
from mathlab.practice import solution as practice_solution\r
from mathlab.progress import listen\r
from mathlab.riemann import riemann_sum\r
from mathlab.solid import solid_picture\r
from mathlab.space_curves import analyze_space_curve, space_trace\r
from mathlab.triple import triple_integral\r
from mathlab.planes import analyze_plane\r
from mathlab.polar import polar_double_integral\r
from mathlab.vectors import analyze_vectors, parse_vector\r
\r
GRAPH_X_MIN = -10.0\r
GRAPH_X_MAX = 10.0\r
GRAPH_POINT_COUNT = 801\r
\r
\r
def sample_for_graph(expression):\r
    as_numeric = numeric_function(expression)\r
    values = []\r
    for index in range(GRAPH_POINT_COUNT):\r
        point = GRAPH_X_MIN + (GRAPH_X_MAX - GRAPH_X_MIN) * index / (GRAPH_POINT_COUNT - 1)\r
        values.append(plot_value(lambda: as_numeric(mpmath.mpf(point))))\r
    return values\r
\r
\r
def graph_x_values():\r
    return [\r
        round(GRAPH_X_MIN + (GRAPH_X_MAX - GRAPH_X_MIN) * index / (GRAPH_POINT_COUNT - 1), 6)\r
        for index in range(GRAPH_POINT_COUNT)\r
    ]\r
\r
\r
def solution(operation, function, equation_latex, result, check, steps, steps_note):\r
    constants = constants_in(function, (X,))\r
    # With constants like a and b there is no single curve to draw.\r
    graph = None\r
    if not constants:\r
        graph = {\r
            "x": graph_x_values(),\r
            "input": sample_for_graph(function),\r
            "result": sample_for_graph(result),\r
        }\r
    return {\r
        "ok": True,\r
        "operation": operation,\r
        "equationLatex": equation_latex,\r
        "resultLatex": to_latex(result),\r
        "resultText": str(result),\r
        "constants": [to_latex(constant) for constant in constants],\r
        "check": check,\r
        "steps": steps,\r
        "stepsNote": steps_note,\r
        "graph": graph,\r
    }\r
\r
\r
def differentiate(function):\r
    derivative, steps, steps_note = derivative_with_steps(function)\r
    equation = rf"\\frac{{d}}{{dx}}\\left[{to_latex(function)}\\right] = {to_latex(derivative)}"\r
    check = check_with_constants(check_derivative, function, derivative)\r
    return solution("differentiate", function, equation, derivative, check, steps, steps_note)\r
\r
\r
def integral_solution(function, antiderivative, check, steps, steps_note):\r
    equation = f"{to_latex(sympy.Integral(function, X))} = {to_latex(antiderivative)} + C"\r
    return solution("integrate", function, equation, antiderivative, check, steps, steps_note)\r
\r
\r
def integrate(function):\r
    return integral_solution(function, *find_antiderivative(function))\r
\r
\r
def expression_text(request):\r
    """The request's expression as plain text. The math input box sends LaTeX."""\r
    expression = request.get("expression", "")\r
    return latex_to_text(expression) if request.get("format") == "latex" else expression\r
\r
\r
def preview(request):\r
    """How the input reads as math, shown while the student types."""\r
    variables = {("x", "y"): (X, Y), ("x", "y", "z"): (X, Y, Z)}.get(\r
        tuple(request.get("variables") or ()), (X,)\r
    )\r
    function = parse_function(expression_text(request), variables)\r
    return {\r
        "ok": True,\r
        "operation": "preview",\r
        "latex": to_latex(function),\r
        "constants": [to_latex(constant) for constant in constants_in(function, variables)],\r
    }\r
\r
\r
def double_request(request):\r
    """A double integral: inside bounds may use the outside variable (r's may\r
    use θ, in polar coordinates); all bounds are LaTeX."""\r
    function = parse_function(expression_text(request), (X, Y))\r
    inner = (request.get("innerLower"), request.get("innerUpper"))\r
    outer = (request.get("lower"), request.get("upper"))\r
    if request.get("order") == "polar":\r
        return polar_double_integral(function, inner, outer)\r
    return double_integral(function, request.get("order"), inner, outer)\r
\r
\r
def solid_bounds(request):\r
    """A triple integral's bounds as (lower, upper) LaTeX pairs, innermost first:\r
    the innermost may use the two other variables, the middle the outermost one."""\r
    return (\r
        (request.get("innerLower"), request.get("innerUpper")),\r
        (request.get("middleLower"), request.get("middleUpper")),\r
        (request.get("lower"), request.get("upper")),\r
    )\r
\r
\r
def constraint_function(request):\r
    """The constraint g, from its math box, or None when the box is empty."""\r
    text = request.get("constraintLatex")\r
    if not isinstance(text, str) or text.strip() == "":\r
        return None\r
    try:\r
        return parse_function(latex_to_text(text), (X, Y, Z))\r
    except InputError as error:\r
        raise InputError(f"g: {error}") from error\r
\r
\r
def constraint_picture_request(request):\r
    return constraint_picture(\r
        parse_function(expression_text(request), (X, Y)),\r
        constraint_function(request),\r
        parse_curve_function(request.get("xExpression"), "x(t)", T),\r
        parse_curve_function(request.get("yExpression"), "y(t)", T),\r
        (number(request.get("lower"), "start of t"), number(request.get("upper"), "end of t")),\r
        int(request.get("positionCount") or 72),\r
    )\r
\r
\r
OPERATIONS = {\r
    "preview": preview,\r
    "differentiate": lambda request: differentiate(parse_function(expression_text(request))),\r
    "integrate": lambda request: integrate(parse_function(expression_text(request))),\r
    # The bounds come from math boxes too, as LaTeX.\r
    "definite": lambda request: definite_integral(\r
        parse_function(expression_text(request)), request.get("lower"), request.get("upper")\r
    ),\r
    "double": double_request,\r
    # The transformation's two sides and the bounds in u and v are LaTeX.\r
    "change": lambda request: change_of_variables(\r
        parse_function(expression_text(request), (X, Y)),\r
        request.get("changeKind"),\r
        request.get("firstLatex"),\r
        request.get("secondLatex"),\r
        request.get("order"),\r
        (request.get("innerLower"), request.get("innerUpper")),\r
        (request.get("lower"), request.get("upper")),\r
    ),\r
    "triple": lambda request: triple_integral(\r
        parse_function(expression_text(request), (X, Y, Z)),\r
        request.get("order"),\r
        solid_bounds(request),\r
        request.get("coordinates") or "rectangular",\r
    ),\r
    # The triple-integrals lesson picture: the same bounds, with f = 1.\r
    "solid": lambda request: solid_picture(request.get("order"), solid_bounds(request)),\r
    "partial": lambda request: partial_derivatives(\r
        parse_function(expression_text(request), (X, Y)), parse_point(request.get("point"))\r
    ),\r
    # Vector components are short plain-text numbers, like -1/2 or sqrt(3).\r
    "vectors": lambda request: analyze_vectors(\r
        parse_vector(request.get("a"), "a"), parse_vector(request.get("b"), "b")\r
    ),\r
    # The plane through three points P, Q, R, typed like vector components.\r
    "plane": lambda request: analyze_plane(request.get("points")),\r
    "slices": lambda request: slices(\r
        parse_function(expression_text(request), (X, Y)), parse_point(request.get("point"))\r
    ),\r
    # The rectangle's bounds are LaTeX, like the other bounds.\r
    "riemann": lambda request: riemann_sum(\r
        parse_function(expression_text(request), (X, Y)),\r
        request.get("rectangle"),\r
        request.get("divisions"),\r
        request.get("sample"),\r
    ),\r
    "curve": analyze_curve,\r
    # The parametric and polar curves lesson picture.\r
    "trace": trace,\r
    "space": analyze_space_curve,\r
    # The space curves lesson picture.\r
    "spaceTrace": space_trace,\r
    # Point coordinates and direction components are LaTeX from math boxes.\r
    "directional": lambda request: directional_derivative(\r
        parse_function(expression_text(request), (X, Y, Z)),\r
        request.get("pointLatex"),\r
        request.get("direction"),\r
    ),\r
    # The directional derivatives lesson picture.\r
    "directions": lambda request: direction_picture(\r
        parse_function(expression_text(request), (X, Y, Z)), request.get("pointLatex")\r
    ),\r
    # Point coordinates are LaTeX from math boxes; near is an optional nearby\r
    # point for a linear approximation.\r
    "tangent": lambda request: tangent_plane(\r
        parse_function(expression_text(request), (X, Y, Z)),\r
        request.get("tangentKind"),\r
        request.get("pointLatex"),\r
        request.get("nearLatex"),\r
    ),\r
    # The tangent planes lesson picture.\r
    "tangentPicture": lambda request: tangent_picture(\r
        parse_function(expression_text(request), (X, Y))\r
    ),\r
    # Critical points of f(x, y), or extreme values of f on g = k; the\r
    # constraint g and its value k are LaTeX from math boxes.\r
    "optimize": lambda request: optimize(\r
        parse_function(expression_text(request), (X, Y, Z)),\r
        request.get("optimizeKind"),\r
        constraint_function(request),\r
        request.get("level"),\r
    ),\r
    # The optimization lesson picture: f on a constraint curve given by x(t), y(t).\r
    "constraintPicture": constraint_picture_request,\r
    # Curve components, field components, and f are LaTeX from math boxes.\r
    "line": line_integral,\r
    # The line integrals lesson picture.\r
    "lineTrace": line_trace,\r
    # F = <P, Q> and a region D described like a double integral's (dy dx or\r
    # dx dy), or in polar coordinates; all LaTeX from math boxes.\r
    "green": green,\r
    # The Green's theorem lesson picture.\r
    "greenSweep": green_sweep,\r
    # F = <P, Q> or <P, Q, R> as LaTeX from math boxes (R empty in the plane).\r
    "curl": curl_divergence,\r
    # The curl and divergence lesson picture, for a field in the plane.\r
    "curlPicture": curl_picture,\r
    # r(u, v) in xExpression, yExpression, zExpression; u from innerLower to\r
    # innerUpper, v from lower to upper; f in expression or F in fieldLatex.\r
    "surface": surface_integral,\r
    # The surface integrals lesson picture.\r
    "surfacePicture": surface_picture,\r
    # F = <P, Q, R> in fieldLatex and a solid E described as for a triple\r
    # integral (coordinates, order, and bounds).\r
    "divergence": divergence_theorem,\r
    # The divergence theorem lesson picture: spheres around the origin.\r
    "fluxPicture": flux_picture,\r
    # F = <P, Q, R> in fieldLatex and a surface r(u, v) as for a surface\r
    # integral; the boundary curve is found from the surface.\r
    "stokes": stokes,\r
    # The Stokes' theorem lesson picture: caps over the unit circle.\r
    "capPicture": cap_picture,\r
    "practice": practice,\r
    "check": check,\r
    "solution": practice_solution,\r
    # The mock proficiency exam: one question by examSeed and index, a check of\r
    # its answer (right or wrong only), and its answer and steps once it is over.\r
    "examQuestion": exam_question_request,\r
    "examCheck": exam_check,\r
    "examSolution": exam_solution,\r
}\r
\r
\r
def run_request(request_json, on_progress=None):\r
    """Entry point from TypeScript. Takes and returns JSON strings.\r
\r
    on_progress, if given, is called with short messages about what a long\r
    calculation is trying.\r
    """\r
    request = json.loads(request_json)\r
    listen(on_progress)\r
    try:\r
        operation = OPERATIONS.get(request.get("operation"))\r
        if operation is None:\r
            raise InputError(f"Unknown operation: {request.get('operation')}")\r
        response = operation(request)\r
    except InputError as error:\r
        response = {"ok": False, "error": str(error)}\r
    except Exception as error:  # Report any SymPy failure instead of crashing the worker.\r
        response = {"ok": False, "error": f"SymPy couldn't finish this calculation ({type(error).__name__})."}\r
    finally:\r
        listen(None)\r
    return json.dumps(response, allow_nan=False)\r
`,"./python/mathlab/change_of_variables.py":`"""Change of variables in a double integral: with x = x(u, v) and\r
y = y(u, v), ∬_R f(x, y) dA = ∬_S f(x(u, v), y(u, v)) |∂(x, y)/∂(u, v)| du dv,\r
where the Jacobian ∂(x, y)/∂(u, v) = x_u y_v − x_v y_u is how much the\r
transformation stretches area. The student gives u and v in terms of x and y\r
(solved here for x and y) or x and y in terms of u and v, and the region S."""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.antiderivatives import NoAntiderivative\r
from mathlab.checks import numeric_function, plot_value\r
from mathlab.double import (\r
    OUTLINE_POINTS,\r
    iterated_integral,\r
    numerical_check,\r
    parse_inside_bound,\r
    parse_outside_bound,\r
)\r
from mathlab.expressions import U, V, X, Y, InputError, to_latex\r
from mathlab.latex_input import latex_to_text\r
from mathlab.numerical import iterated_value, no_formula_step, numerical_answer_check, shown\r
from mathlab.parsing import constants_in, parse_function\r
from mathlab.progress import report\r
from mathlab.steps import make_step, separate\r
\r
ORDERS = {"du dv": (U, V), "dv du": (V, U)}\r
# Points along each direction of S where the Jacobian's sign is sampled.\r
SIGN_SAMPLES = 5\r
\r
\r
def parse_part(text, name, variables):\r
    """One side of the transformation, like u = x + y: only its own variables."""\r
    if not isinstance(text, str) or text.strip() == "":\r
        raise InputError(f"Enter {name}.")\r
    try:\r
        part = parse_function(latex_to_text(text), variables)\r
    except InputError as error:\r
        raise InputError(f"{name}: {error}") from error\r
    if constants_in(part, variables):\r
        allowed = " and ".join(variable.name for variable in variables)\r
        raise InputError(f"{name} can use only {allowed}.")\r
    return part\r
\r
\r
def transformation(kind, first_text, second_text):\r
    """x and y in terms of u and v, and the step that solved for them (None\r
    when they were given)."""\r
    if kind == "xy":\r
        return parse_part(first_text, "x(u, v)", (U, V)), parse_part(second_text, "y(u, v)", (U, V)), None\r
    if kind != "uv":\r
        raise InputError("Choose which you are giving: u and v, or x and y.")\r
    u_of, v_of = parse_part(first_text, "u(x, y)", (X, Y)), parse_part(second_text, "v(x, y)", (X, Y))\r
    return solve_for_xy(u_of, v_of)\r
\r
\r
def solve_for_xy(u_of, v_of):\r
    """x and y in terms of u and v from u = u_of(x, y) and v = v_of(x, y), and\r
    the step that shows it. Practice problems use it too."""\r
    try:\r
        solutions = sympy.solve([sympy.Eq(U, u_of), sympy.Eq(V, v_of)], [X, Y], dict=True)\r
    except NotImplementedError:\r
        solutions = []\r
    if len(solutions) != 1 or set(solutions[0]) != {X, Y}:\r
        raise InputError(\r
            "These couldn't be solved for x and y in exactly one way. Enter x and y in terms of u and v "\r
            "instead."\r
        )\r
    x_of, y_of = (sympy.simplify(solutions[0][variable]) for variable in (X, Y))\r
    step = make_step(\r
        "Solve for x and y",\r
        r"The formula needs $x$ and $y$ in terms of $u$ and $v$, so solve the two equations for them.",\r
        [\r
            rf"u = {to_latex(u_of)},\\ v = {to_latex(v_of)} \\implies x = {to_latex(x_of)},\\ y = {to_latex(y_of)}",\r
        ],\r
    )\r
    return x_of, y_of, step\r
\r
\r
def sign_on_region(jacobian, inside, outside, inner, outer):\r
    """1 or -1 where the Jacobian keeps one sign inside S. Raises InputError\r
    when it changes sign there, so the transformation folds the region over."""\r
    as_numeric = numeric_function(jacobian, (inside, outside))\r
    low, high = (numeric_function(bound, (outside,)) for bound in inner)\r
    a, b = (mpmath.mpf(str(sympy.N(bound, 20))) for bound in outer)\r
    signs = set()\r
    for i in range(1, SIGN_SAMPLES + 1):\r
        o = a + (b - a) * i / (SIGN_SAMPLES + 1)\r
        start, end = (plot_value(lambda bound=bound: bound(o)) for bound in (low, high))\r
        if start is None or end is None:\r
            raise InputError("The inside bounds aren't defined along the whole outside range.")\r
        for j in range(1, SIGN_SAMPLES + 1):\r
            value = plot_value(lambda: as_numeric(start + (end - start) * j / (SIGN_SAMPLES + 1), o))\r
            if value is not None and abs(value) > 1e-12:\r
                signs.add(1 if value > 0 else -1)\r
    if len(signs) > 1:\r
        raise InputError(\r
            "The Jacobian changes sign inside the region, so the transformation folds it over. Split the "\r
            "region where the Jacobian is 0."\r
        )\r
    return signs.pop() if signs else 1\r
\r
\r
def region_outlines(x_of, y_of, inside, outside, inner, outer):\r
    """S's boundary in the uv-plane, and its image, R's boundary, in the xy-plane."""\r
    low, high = (numeric_function(bound, (outside,)) for bound in inner)\r
    a, b = (float(bound) for bound in outer)\r
    outside_points = [a + (b - a) * index / (OUTLINE_POINTS - 1) for index in range(OUTLINE_POINTS)]\r
    edges = [\r
        [plot_value(lambda o=o, bound=bound: bound(mpmath.mpf(o))) for o in outside_points] for bound in (low, high)\r
    ]\r
    if any(value is None for edge in edges for value in edge):\r
        raise InputError("The inside integral's bounds aren't defined along the whole outside range.")\r
    # Along the lower edge, up the far side, back along the upper edge, and closed.\r
    path = [\r
        *zip(edges[0], outside_points),\r
        *((edges[0][-1] + (edges[1][-1] - edges[0][-1]) * k / 10, outside_points[-1]) for k in range(1, 10)),\r
        *zip(reversed(edges[1]), reversed(outside_points)),\r
        *((edges[1][0] + (edges[0][0] - edges[1][0]) * k / 10, outside_points[0]) for k in range(1, 11)),\r
    ]\r
    uv = [(i, o) if inside == U else (o, i) for i, o in path]\r
    x_numeric, y_numeric = (numeric_function(part, (U, V)) for part in (x_of, y_of))\r
    xy = [\r
        tuple(plot_value(lambda part=part: part(mpmath.mpf(u), mpmath.mpf(v))) for part in (x_numeric, y_numeric))\r
        for u, v in uv\r
    ]\r
    if any(value is None for point in xy for value in point):\r
        raise InputError("x and y aren't defined everywhere on the region's edge.")\r
    return {\r
        "uv": {"x": [u for u, _ in uv], "y": [v for _, v in uv]},\r
        "xy": {"x": [x for x, _ in xy], "y": [y for _, y in xy]},\r
    }\r
\r
\r
def change_of_variables(function, kind, first_text, second_text, order, inner_texts, outer_texts):\r
    if order not in ORDERS:\r
        raise InputError("Choose the order of integration: du dv or dv du.")\r
    inside, outside = ORDERS[order]\r
    constants = constants_in(function, (X, Y))\r
    if constants:\r
        names = ", ".join(str(constant) for constant in constants)\r
        raise InputError(\r
            f"A double integral needs a function of x and y alone, so its answer is a number. Remove {names}."\r
        )\r
    x_of, y_of, solve_step = transformation(kind, first_text, second_text)\r
    inner = tuple(parse_inside_bound(text, name, inside, outside) for text, name in zip(inner_texts, ("lower", "upper")))\r
    outer = tuple(parse_outside_bound(text, name) for text, name in zip(outer_texts, ("lower", "upper")))\r
    if not sympy.simplify(outer[1] - outer[0]).is_positive:\r
        raise InputError("The outside integral's lower bound must be less than its upper bound.")\r
    response, _ = solve_change(function, x_of, y_of, solve_step, inside, outside, inner, outer)\r
    return response\r
\r
\r
def solve_change(function, x_of, y_of, solve_step, inside, outside, inner, outer):\r
    """The response for ∬ f dA with x = x_of(u, v) and y = y_of(u, v) over the\r
    region S given by inner and outer, and its exact value (None when it was\r
    computed numerically). solve_step shows how x and y were found, or is\r
    None when they were given. Practice problems use it too."""\r
    rows =[[sympy.diff(part, variable) for variable in (U, V)] for part in (x_of, y_of)]\r
    jacobian = sympy.simplify(rows[0][0] * rows[1][1] - rows[0][1] * rows[1][0])\r
    if jacobian == 0:\r
        raise InputError(\r
            "The Jacobian is 0, so this isn't a change of variables: it squashes the region onto a curve "\r
            "or a point."\r
        )\r
    sign = sign_on_region(jacobian, inside, outside, inner, outer)\r
    size = sympy.simplify(sign * jacobian)\r
    graph = region_outlines(x_of, y_of, inside, outside, inner, outer)\r
\r
    entries = r" \\\\ ".join(" & ".join(to_latex(entry) for entry in row) for row in rows)\r
    jacobian_latex = (\r
        r"\\frac{\\partial(x, y)}{\\partial(u, v)} = "\r
        r"\\begin{vmatrix} x_u & x_v \\\\ y_u & y_v \\end{vmatrix} = "\r
        rf"\\begin{{vmatrix}} {entries} \\end{{vmatrix}} = {to_latex(jacobian)}"\r
    )\r
    substituted = sympy.simplify(function.subs({X: x_of, Y: y_of}, simultaneous=True))\r
    integrand = sympy.simplify(substituted * size)\r
    shown_function = rf"\\left({to_latex(function)}\\right)" if function.is_Add else to_latex(function)\r
    written = rf"\\iint_R {shown_function}\\, dA"\r
    iterated = to_latex(sympy.Integral(integrand, (inside, *inner), (outside, *outer)))\r
    steps = [\r
        make_step(\r
            "Change of variables",\r
            r"With $x = x(u, v)$ and $y = y(u, v)$, the region $R$ in the $xy$-plane comes from a region "\r
            r"$S$ in the $uv$-plane, and each small piece of area is stretched by the Jacobian's absolute "\r
            r"value: $dA = \\left|\\frac{\\partial(x, y)}{\\partial(u, v)}\\right| du\\, dv$.",\r
            [\r
                r"\\iint_R f(x, y)\\, dA",\r
                r"\\iint_S f(x(u, v), y(u, v)) \\left|\\frac{\\partial(x, y)}{\\partial(u, v)}\\right| du\\, dv",\r
            ],\r
        ),\r
        solve_step,\r
        make_step(\r
            "Jacobian",\r
            r"The Jacobian is the determinant of the partial derivatives of $x$ and $y$: "\r
            r"$\\frac{\\partial(x, y)}{\\partial(u, v)} = x_u y_v - x_v y_u$. Its absolute value is the "\r
            r"factor by which the transformation stretches area.",\r
            # Two facts, one per line: chained with = they would read J = |J|.\r
            [separate(jacobian_latex, rf"\\left|\\frac{{\\partial(x, y)}}{{\\partial(u, v)}}\\right| = {to_latex(size)}")],\r
        ),\r
        make_step(\r
            "Write the integrand in u and v",\r
            r"Replace $x$ and $y$ by their formulas, and multiply by the Jacobian's absolute value.",\r
            [\r
                rf"{shown_function} \\left|\\frac{{\\partial(x, y)}}{{\\partial(u, v)}}\\right|",\r
                rf"{to_latex(substituted)} \\cdot {to_latex(size)}",\r
                to_latex(integrand),\r
            ],\r
        ),\r
    ]\r
    steps = [step for step in steps if step is not None]\r
    solution = {\r
        "ok": True,\r
        "operation": "change",\r
        "jacobianLatex": jacobian_latex,\r
        "stepsNote": None,\r
        "graph": graph,\r
    }\r
    try:\r
        _, integral_steps, value = iterated_integral(integrand, inside, outside, inner, outer, written=written)\r
    except NoAntiderivative as failure:\r
        report("No formula was found, so integrating numerically…")\r
        value = iterated_value(integrand, (inside, outside), (inner, outer))\r
        return {\r
            **solution,\r
            "equationLatex": rf"{written} = {iterated} \\approx {shown(value)}",\r
            "check": numerical_answer_check(value, "the same method with twice as many points"),\r
            "steps": [*steps, no_formula_step(failure.function, failure.variable)],\r
        }, None\r
    # SymPy writes (e - 1/e)/2 as sinh 1, which a Calc III student hasn't met.\r
    if value.has(sympy.sinh, sympy.cosh, sympy.tanh):\r
        # factor_terms takes out only the common number: 3(e - e^-1)/4.\r
        value = sympy.factor_terms(sympy.expand(value.rewrite(sympy.exp)))\r
    equation = f"{written} = {iterated} = {to_latex(value)}"\r
    if not value.is_Rational:\r
        equation += rf" \\approx {mpmath.nstr(mpmath.mpf(str(sympy.N(value, 15))), 6)}"\r
    report("Checking the answer numerically…")\r
    return {\r
        **solution,\r
        "equationLatex": equation,\r
        "check": numerical_check(integrand, inside, outside, inner, outer, value),\r
        "steps": [*steps, *integral_steps],\r
    }, value\r
`,"./python/mathlab/checks.py":`"""Independent numerical checks of answers, so a wrong answer is flagged."""\r
\r
import itertools\r
import math\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.expressions import X, Y, to_latex\r
\r
# Points where answers are checked. They avoid 0, integers, and common\r
# singularities such as pi/2 so that most functions are defined at most of them.\r
CHECK_POINTS = (-2.37, -1.29, -0.53, 0.31, 0.87, 1.67, 2.61)\r
# (x, y) points for functions of two variables, in all four quadrants.\r
CHECK_POINTS_2D = tuple(zip(CHECK_POINTS, (1.13, -0.71, 2.07, -1.83, 0.47, -2.29, 1.59)))\r
# (x, y, z) points for functions of three variables, in many octants.\r
CHECK_POINTS_3D = tuple(\r
    (x, y, z) for (x, y), z in zip(CHECK_POINTS_2D, (0.83, -1.41, 1.97, -0.67, 2.23, -1.79, 0.59))\r
)\r
MIN_CHECK_POINTS = 3\r
CHECK_PRECISION_DIGITS = 30\r
CHECK_TOLERANCE = mpmath.mpf("1e-12")\r
\r
# Values tried for constants like a and b. Checks need numbers, so an answer\r
# with constants is checked with these plugged in. They avoid 0 and 1, which\r
# can hide mistakes.\r
CONSTANT_TEST_VALUES = (1.37, 0.73, 2.19, 1.61, 0.58, 2.83, 1.17, 0.91)\r
\r
# Expressions larger than this are not passed to sympy.simplify, which can be slow.\r
MAX_SIMPLIFY_SIZE = 40\r
\r
\r
def test_values(constants):\r
    """Numbers to substitute for constants (in order), for checking answers."""\r
    return {\r
        constant: sympy.Rational(str(value))\r
        for constant, value in zip(constants, itertools.cycle(CONSTANT_TEST_VALUES))\r
    }\r
\r
\r
def check_with_constants(check, function, result, variables=(X,)):\r
    """Run check(function, result). Checks need numbers, so any constants\r
    (like a and b) get test values, and the detail says which."""\r
    constants = sorted(function.free_symbols - set(variables), key=str)\r
    if not constants:\r
        return check(function, result)\r
    values = test_values(constants)\r
    outcome = check(function.subs(values), result.subs(values))\r
    settings = ", ".join(f"\${to_latex(constant)} = {float(value):g}$" for constant, value in values.items())\r
    return {**outcome, "detail": f"{outcome['detail']} (Checked with {settings}.)"}\r
\r
\r
def numeric_function(expression, variables=(X,)):\r
    return sympy.lambdify(variables, expression, modules="mpmath")\r
\r
\r
def real_value(compute):\r
    """Run compute() and return its value as a real mpf, or None if it is not a finite real number."""\r
    try:\r
        value = mpmath.mpmathify(compute())\r
    except Exception:  # Undefined points raise many error types; all mean "no value here".\r
        return None\r
    if isinstance(value, mpmath.mpc):\r
        if abs(value.imag) > CHECK_TOLERANCE * max(1, abs(value.real)):\r
            return None\r
        value = value.real\r
    if not mpmath.isfinite(value):\r
        return None\r
    return value\r
\r
\r
def check_points_for(variables):\r
    if len(variables) == 3:\r
        return CHECK_POINTS_3D\r
    return CHECK_POINTS_2D if len(variables) == 2 else tuple((point,) for point in CHECK_POINTS)\r
\r
\r
def plot_value(compute):\r
    """compute()'s value as a float for a graph, or None where there is no real value."""\r
    value = real_value(compute)\r
    if value is None:\r
        return None\r
    number = float(value)\r
    return number if math.isfinite(number) else None\r
\r
\r
def compare_at_check_points(expected, actual, variables=(X,), points=None):\r
    """Count the check points where expected and actual agree and disagree.\r
\r
    Both are numeric functions of the variables. Points where either side has\r
    no real value are skipped.\r
    """\r
    agreed = disagreed = 0\r
    with mpmath.workdps(CHECK_PRECISION_DIGITS):\r
        for point in points or check_points_for(variables):\r
            coordinates = [mpmath.mpf(coordinate) for coordinate in point]\r
            expected_value = real_value(lambda: expected(*coordinates))\r
            actual_value = real_value(lambda: actual(*coordinates))\r
            if expected_value is None or actual_value is None:\r
                continue\r
            scale = max(1, abs(expected_value), abs(actual_value))\r
            if abs(expected_value - actual_value) <= CHECK_TOLERANCE * scale:\r
                agreed += 1\r
            else:\r
                disagreed += 1\r
    return agreed, disagreed\r
\r
\r
def agree_numerically(first, second, variables=(X,)):\r
    """True when two expressions have the same value at every check point\r
    where both have one, and there is at least one such point: points where\r
    neither can be evaluated prove nothing."""\r
    agreed, disagreed = compare_at_check_points(\r
        numeric_function(first, variables), numeric_function(second, variables), variables\r
    )\r
    return agreed > 0 and disagreed == 0\r
\r
\r
def numeric_check(agreed, disagreed, verified_detail, failed_detail):\r
    if disagreed > 0:\r
        return {"status": "failed", "detail": failed_detail}\r
    if agreed >= MIN_CHECK_POINTS:\r
        return {"status": "verified", "detail": verified_detail.format(count=agreed)}\r
    return {\r
        "status": "unchecked",\r
        "detail": "Couldn't test this answer: the function isn't defined at enough test points.",\r
    }\r
\r
\r
def check_derivative(function, derivative):\r
    as_numeric = numeric_function(function)\r
    agreed, disagreed = compare_at_check_points(\r
        lambda point: mpmath.diff(as_numeric, point),\r
        numeric_function(derivative),\r
    )\r
    return numeric_check(\r
        agreed,\r
        disagreed,\r
        "Matches a high-precision numerical derivative at {count} test points.",\r
        "Doesn't match a numerical derivative. Don't trust this answer.",\r
    )\r
\r
\r
def check_partial_derivative(function, derivative, variable):\r
    """Compare with a numerical partial derivative: vary one coordinate, hold the other."""\r
    variables = (X, Y)\r
    index = variables.index(variable)\r
    as_numeric = numeric_function(function, variables)\r
\r
    def numerical_partial(*point):\r
        def along_variable(value):\r
            coordinates = list(point)\r
            coordinates[index] = value\r
            return as_numeric(*coordinates)\r
\r
        return mpmath.diff(along_variable, point[index])\r
\r
    agreed, disagreed = compare_at_check_points(\r
        numerical_partial, numeric_function(derivative, variables), variables\r
    )\r
    return numeric_check(\r
        agreed,\r
        disagreed,\r
        "Matches a high-precision numerical partial derivative at {count} test points.",\r
        "Doesn't match a numerical partial derivative. Don't trust this answer.",\r
    )\r
\r
\r
def points_where_it_holds(antiderivative, variable):\r
    """For an answer that holds only on part of the line (one Piecewise piece,\r
    like x > 2 after x = 2 sec θ), check points inside that part, so it gets\r
    enough of them; None for the usual check points."""\r
    if not (isinstance(antiderivative, sympy.Piecewise) and len(antiderivative.args) == 1):\r
        return None\r
    try:\r
        region = antiderivative.args[0][1].as_set()\r
    except NotImplementedError:\r
        return None\r
    offsets = (0.31, 0.87, 1.67, 2.61)\r
    candidates = list(CHECK_POINTS)\r
    if region.inf.is_finite:\r
        candidates += [float(region.inf) + offset for offset in offsets]\r
    if region.sup.is_finite:\r
        candidates += [float(region.sup) - offset for offset in offsets]\r
    return tuple((point,) for point in candidates if region.contains(point) == sympy.true)\r
\r
\r
def check_antiderivative(function, antiderivative, variable=X):\r
    derivative = sympy.diff(antiderivative, variable)\r
    difference = derivative - function\r
    if sympy.count_ops(difference) <= MAX_SIMPLIFY_SIZE and sympy.simplify(difference) == 0:\r
        return {\r
            "status": "verified",\r
            "detail": "Differentiating the answer gives back your function exactly.",\r
        }\r
    variables = (variable,)\r
    agreed, disagreed = compare_at_check_points(\r
        numeric_function(function, variables),\r
        numeric_function(derivative, variables),\r
        variables,\r
        points_where_it_holds(antiderivative, variable),\r
    )\r
    return numeric_check(\r
        agreed,\r
        disagreed,\r
        "Differentiating the answer matches your function at {count} test points.",\r
        "Differentiating the answer doesn't give back your function. Don't trust this answer.",\r
    )\r
\r
\r
def undefined_where_function_is_defined(function, antiderivative, variable=X):\r
    as_numeric = numeric_function(function, (variable,))\r
    antiderivative_numeric = numeric_function(antiderivative, (variable,))\r
    with mpmath.workdps(CHECK_PRECISION_DIGITS):\r
        return any(\r
            real_value(lambda: as_numeric(mpmath.mpf(point))) is not None\r
            and real_value(lambda: antiderivative_numeric(mpmath.mpf(point))) is None\r
            for point in CHECK_POINTS\r
        )\r
`,"./python/mathlab/curl_div.py":`"""Curl and divergence of a vector field F = ⟨P, Q, R⟩, or ⟨P, Q⟩ in the plane.\r
\r
The divergence ∇ · F = P_x + Q_y + R_z is a number at each point: how much F\r
spreads out from it (a source if positive, a sink if negative). The curl\r
∇ × F = ⟨R_y − Q_z, P_z − R_x, Q_x − P_y⟩ is a vector: its direction is the\r
axis F turns around there, and its length how fast. A field in the plane is\r
⟨P, Q, 0⟩ with P and Q free of z, so its curl is (Q_x − P_y) k, the integrand\r
of Green's theorem.\r
\r
Both are checked against partial derivatives taken numerically, straight from\r
the typed components.\r
"""\r
\r
import math\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.checks import CHECK_POINTS_2D, numeric_check, real_value\r
from mathlab.expressions import X, Y, Z, InputError, to_latex\r
from mathlab.latex_input import latex_to_text\r
from mathlab.line_integrals import defined_everywhere, field_arrows, potential_function\r
from mathlab.parsing import parse_function\r
from mathlab.steps import make_step, separate\r
from mathlab.tangent import only_variables\r
from mathlab.vectors import vector_latex\r
\r
CHECK_DIGITS = 30\r
CHECK_TOLERANCE = mpmath.mpf("1e-10")\r
# (x, y, z) points for checking a field in space.\r
CHECK_POINTS_3D = tuple(\r
    (x, y, z) for (x, y), z in zip(CHECK_POINTS_2D, (0.83, -1.47, 0.29, 1.91, -0.61, 2.43, -2.17))\r
)\r
# The Solver draws a field in the plane over this square.\r
GRAPH_HALF_WIDTH = 2\r
# The lesson picture: the point moves over [-2, 2] in steps of 0.25, with a\r
# circle of this radius around it, and F at this many points on the circle\r
# (the integrals around it use more).\r
PICTURE_HALF_WIDTH = 2\r
PICTURE_STEP = 0.25\r
CIRCLE_RADIUS = 0.5\r
RING_ARROWS = 8\r
CIRCLE_POINTS = 64\r
NAMES = ("P", "Q", "R")\r
\r
\r
def parse_field(texts):\r
    """F's components, and the variables they may use: ⟨P, Q⟩ in the plane\r
    when R is empty, ⟨P, Q, R⟩ in space."""\r
    texts = list(texts or [])\r
    texts += [""] * (3 - len(texts))\r
    space = isinstance(texts[2], str) and texts[2].strip() != ""\r
    variables = (X, Y, Z) if space else (X, Y)\r
    components = []\r
    for text, name in zip(texts[: len(variables)], NAMES):\r
        if not isinstance(text, str) or text.strip() == "":\r
            raise InputError(f"Enter {name}.")\r
        try:\r
            component = parse_function(latex_to_text(text), (X, Y, Z))\r
        except InputError as error:\r
            raise InputError(f"{name}: {error}") from error\r
        if not space and component.has(Z):\r
            raise InputError("R is empty, so F is a field in the plane and P and Q can use only x and y.")\r
        only_variables(component, variables, name)\r
        components.append(component)\r
    return sympy.Matrix(components), variables\r
\r
\r
def partials_step(field, variables):\r
    names = [to_latex(variable) for variable in variables]\r
    rows = [\r
        r", \\quad ".join(\r
            rf"\\frac{{\\partial {name}}}{{\\partial {variable}}} = {to_latex(sympy.diff(component, symbol))}"\r
            for variable, symbol in zip(names, variables)\r
        )\r
        for name, component in zip(NAMES, field)\r
    ]\r
    return make_step(\r
        "Partial derivatives of the components",\r
        r"Curl and divergence are built from the partial derivatives of $P$, $Q$"\r
        + (r", and $R$" if len(variables) == 3 else "")\r
        + r". Each treats the other variables as constants.",\r
        [separate(*rows)],\r
    )\r
\r
\r
def divergence(field, variables):\r
    """∇ · F and its step."""\r
    terms = [sympy.diff(component, variable) for component, variable in zip(field, variables)]\r
    value = tidy(sum(terms), variables)\r
    symbolic = " + ".join(\r
        rf"\\frac{{\\partial {name}}}{{\\partial {to_latex(variable)}}}" for name, variable in zip(NAMES, variables)\r
    )\r
    added = " + ".join(parenthesized(term) for term in terms)\r
    step = make_step(\r
        "Divergence",\r
        r"$\\nabla \\cdot \\mathbf{F}$, like a dot product of $\\nabla = \\left\\langle \\frac{\\partial}{\\partial x}, "\r
        r"\\frac{\\partial}{\\partial y}, \\frac{\\partial}{\\partial z} \\right\\rangle$ with $\\mathbf{F}$: add the "\r
        r"derivative of each component in its own direction.",\r
        [r"\\nabla \\cdot \\mathbf{F}", symbolic, added, to_latex(value)],\r
    )\r
    return value, step\r
\r
\r
def tidy(value, variables):\r
    """Simplified; a polynomial is expanded, as textbooks write xz + z, not z(x + 1)."""\r
    simpler = sympy.simplify(value)\r
    return sympy.expand(simpler) if simpler.is_polynomial(*variables) else simpler\r
\r
\r
def parenthesized(value):\r
    text = to_latex(value)\r
    return rf"\\left({text}\\right)" if value.could_extract_minus_sign() or value.is_Add else text\r
\r
\r
def curl(field, variables):\r
    """∇ × F (a vector with three components, even in the plane) and its step."""\r
    P, Q, R = (*field, sympy.Integer(0)) if len(variables) == 2 else field\r
    parts = [\r
        (sympy.diff(R, Y), sympy.diff(Q, Z)),\r
        (sympy.diff(P, Z), sympy.diff(R, X)),\r
        (sympy.diff(Q, X), sympy.diff(P, Y)),\r
    ]\r
    value = sympy.Matrix([tidy(first - second, variables) for first, second in parts])\r
    differences = [rf"{parenthesized(first)} - {parenthesized(second)}" for first, second in parts]\r
    determinant = (\r
        r"\\begin{vmatrix} \\mathbf{i} & \\mathbf{j} & \\mathbf{k} \\\\ "\r
        r"\\frac{\\partial}{\\partial x} & \\frac{\\partial}{\\partial y} & \\frac{\\partial}{\\partial z} \\\\ "\r
        rf"{'P' if len(variables) == 3 else to_latex(P)} & {'Q' if len(variables) == 3 else to_latex(Q)} & "\r
        rf"{'R' if len(variables) == 3 else '0'} \\end{{vmatrix}}"\r
    )\r
    if len(variables) == 2:\r
        explanation = (\r
            r"Think of $\\mathbf{F}$ as $\\langle P, Q, 0 \\rangle$, with $P$ and $Q$ free of $z$. Then only the "\r
            r"$\\mathbf{k}$-component is left: $\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y}$, "\r
            r"the integrand of Green's theorem."\r
        )\r
        math_parts = [\r
            r"\\nabla \\times \\mathbf{F}",\r
            determinant,\r
            rf"\\left\\langle 0, 0, {differences[2]} \\right\\rangle",\r
            vector_latex(value),\r
        ]\r
    else:\r
        explanation = (\r
            r"Expand the determinant like a cross product of $\\nabla$ with $\\mathbf{F}$: "\r
            r"$\\nabla \\times \\mathbf{F} = \\left\\langle \\frac{\\partial R}{\\partial y} - \\frac{\\partial Q}{\\partial z}, "\r
            r"\\frac{\\partial P}{\\partial z} - \\frac{\\partial R}{\\partial x}, "\r
            r"\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y} \\right\\rangle$."\r
        )\r
        math_parts = [\r
            r"\\nabla \\times \\mathbf{F}",\r
            determinant,\r
            rf"\\left\\langle {', '.join(differences)} \\right\\rangle",\r
            vector_latex(value),\r
        ]\r
    return value, make_step("Curl", explanation, math_parts)\r
\r
\r
def meaning(field, variables, div, rotation):\r
    """What the answers say about F: the step, and a potential function when F\r
    is conservative (None otherwise)."""\r
    zero_curl = all(component == 0 for component in rotation)\r
    everywhere = all(defined_everywhere(component) for component in field)\r
    sentences = []\r
    substeps = []\r
    potential = None\r
    if zero_curl and everywhere:\r
        found = potential_function(field, variables)\r
        if found is not None:\r
            potential, substeps = found\r
        sentences.append(\r
            r"$\\nabla \\times \\mathbf{F} = \\mathbf{0}$ and $\\mathbf{F}$ is defined everywhere, so $\\mathbf{F}$ is "\r
            r"irrotational and conservative: $\\mathbf{F} = \\nabla f$ for a potential function $f$"\r
            + (", found below." if potential is not None else ".")\r
        )\r
    elif zero_curl:\r
        sentences.append(\r
            r"$\\nabla \\times \\mathbf{F} = \\mathbf{0}$, so $\\mathbf{F}$ is irrotational: it doesn't spin anything. "\r
            r"It isn't defined everywhere, though, so it may still not be conservative."\r
        )\r
    else:\r
        sentences.append(\r
            r"$\\nabla \\times \\mathbf{F} \\ne \\mathbf{0}$, so $\\mathbf{F}$ spins a tiny paddle wheel somewhere "\r
            r"and isn't conservative (a gradient field always has curl $\\mathbf{0}$)."\r
        )\r
    if div == 0:\r
        sentences.append(r"$\\nabla \\cdot \\mathbf{F} = 0$, so $\\mathbf{F}$ is incompressible: no sources or sinks.")\r
    else:\r
        sentences.append(\r
            r"$\\nabla \\cdot \\mathbf{F} \\ne 0$, so $\\mathbf{F}$ spreads out (or gathers in) somewhere"\r
            + (\r
                r", and it isn't the curl of any field, since $\\nabla \\cdot (\\nabla \\times \\mathbf{G}) = 0$ always."\r
                if len(variables) == 3\r
                else "."\r
            )\r
        )\r
    step = make_step("What curl and divergence say", " ".join(sentences), [], substeps)\r
    return step, potential\r
\r
\r
def numerical_partials(field, variables, point):\r
    """Every ∂(component)/∂(variable) at the point, numerically, from the typed field."""\r
    functions = [sympy.lambdify(variables, component, modules="mpmath") for component in field]\r
    orders = [tuple(1 if i == j else 0 for j in range(len(variables))) for i in range(len(variables))]\r
    return [[mpmath.diff(function, tuple(point), order) for order in orders] for function in functions]\r
\r
\r
def check(field, variables, exact, combine, what):\r
    """Compare an exact answer (a list of expressions) with the same thing built\r
    from numerical partial derivatives, at the check points."""\r
    points = CHECK_POINTS_3D if len(variables) == 3 else CHECK_POINTS_2D\r
    exact_functions = [sympy.lambdify(variables, value, modules="mpmath") for value in exact]\r
    agreed = disagreed = 0\r
    with mpmath.workdps(CHECK_DIGITS):\r
        for point in points:\r
            coordinates = [mpmath.mpf(coordinate) for coordinate in point]\r
            try:\r
                partials = numerical_partials(field, variables, coordinates)\r
                numeric = combine(partials)\r
            except (ValueError, ZeroDivisionError, TypeError, OverflowError):\r
                continue\r
            values = [real_value(lambda f=f: f(*coordinates)) for f in exact_functions]\r
            numbers = [real_value(lambda n=n: n) for n in numeric]\r
            if any(value is None for value in values + numbers):\r
                continue\r
            if all(abs(a - b) <= CHECK_TOLERANCE * max(1, abs(a)) for a, b in zip(values, numbers)):\r
                agreed += 1\r
            else:\r
                disagreed += 1\r
    return numeric_check(\r
        agreed,\r
        disagreed,\r
        f"Matches the {what} built from numerical partial derivatives of the typed field at {{count}} test points.",\r
        f"Doesn't match the {what} built from numerical partial derivatives. Treat this answer with caution.",\r
    )\r
\r
\r
def numerical_divergence(partials):\r
    return [sum(partials[i][i] for i in range(len(partials)))]\r
\r
\r
def numerical_curl(partials):\r
    if len(partials) == 2:\r
        return [0, 0, partials[1][0] - partials[0][1]]\r
    return [\r
        partials[2][1] - partials[1][2],\r
        partials[0][2] - partials[2][0],\r
        partials[1][0] - partials[0][1],\r
    ]\r
\r
\r
def solve_curl_divergence(field, variables):\r
    """The steps, ∇ · F, ∇ × F, and a potential function (or None). Practice\r
    problems use it too."""\r
    first = partials_step(field, variables)\r
    div, div_step = divergence(field, variables)\r
    rotation, curl_step = curl(field, variables)\r
    meaning_step, potential = meaning(field, variables, div, rotation)\r
    return {\r
        "steps": [first, div_step, curl_step, meaning_step],\r
        "divergence": div,\r
        "curl": rotation,\r
        "potential": potential,\r
    }\r
\r
\r
def curl_divergence(request):\r
    field, variables = parse_field(request.get("fieldLatex"))\r
    solved = solve_curl_divergence(field, variables)\r
    names = ", ".join(to_latex(variable) for variable in variables)\r
    results = [\r
        {"label": "Divergence", "latex": rf"\\nabla \\cdot \\mathbf{{F}} = {to_latex(solved['divergence'])}"},\r
        {"label": "Curl", "latex": rf"\\nabla \\times \\mathbf{{F}} = {vector_latex(solved['curl'])}"},\r
    ]\r
    if solved["potential"] is not None:\r
        results.append({"label": "Potential function", "latex": rf"f({names}) = {to_latex(solved['potential'])}"})\r
    arrows = None\r
    if len(variables) == 2:\r
        corners = [-GRAPH_HALF_WIDTH, GRAPH_HALF_WIDTH]\r
        arrows = field_arrows(field, variables, corners, corners)\r
    return {\r
        "ok": True,\r
        "operation": "curl",\r
        "fieldLatex": rf"\\mathbf{{F}}({names}) = {vector_latex(field)}",\r
        "results": results,\r
        "checks": [\r
            {\r
                "label": "Divergence",\r
                "check": check(field, variables, [solved["divergence"]], numerical_divergence, "divergence"),\r
            },\r
            {"label": "Curl", "check": check(field, variables, list(solved["curl"]), numerical_curl, "curl")},\r
        ],\r
        "steps": solved["steps"],\r
        "graph": None if arrows is None else {"arrows": arrows},\r
    }\r
\r
\r
# ------------------------------------------------------------------ the lesson picture\r
\r
\r
def curl_picture(request):\r
    """The lesson picture, for a field in the plane: arrows over a square, and\r
    at every point the slider reaches, ∇ · F and (∇ × F) · k, the flux out of a\r
    small circle around the point and the circulation around it (each divided\r
    by the circle's area), and F at a few points on the circle."""\r
    field, variables = parse_field(request.get("fieldLatex"))\r
    if len(variables) != 2:\r
        raise InputError("The picture is for fields in the plane.")\r
    P, Q = (sympy.lambdify(variables, component, modules="math") for component in field)\r
    div = sympy.lambdify(variables, divergence(field, variables)[0], modules="math")\r
    spin = sympy.lambdify(variables, curl(field, variables)[0][2], modules="math")\r
    count = round(2 * PICTURE_HALF_WIDTH / PICTURE_STEP) + 1\r
    values = [round(-PICTURE_HALF_WIDTH + PICTURE_STEP * index, 6) for index in range(count)]\r
    area = math.pi * CIRCLE_RADIUS**2\r
\r
    def at(x, y):\r
        try:\r
            flux = circulation = 0.0\r
            # The trapezoid rule around a closed curve is very accurate.\r
            for k in range(CIRCLE_POINTS):\r
                angle = 2 * math.pi * k / CIRCLE_POINTS\r
                c, s = math.cos(angle), math.sin(angle)\r
                u, v = P(x + CIRCLE_RADIUS * c, y + CIRCLE_RADIUS * s), Q(x + CIRCLE_RADIUS * c, y + CIRCLE_RADIUS * s)\r
                # n ds = ⟨cos, sin⟩ r dθ outward; T ds = ⟨−sin, cos⟩ r dθ.\r
                flux += (u * c + v * s) * CIRCLE_RADIUS\r
                circulation += (-u * s + v * c) * CIRCLE_RADIUS\r
            step = 2 * math.pi / CIRCLE_POINTS\r
            ring = []\r
            for k in range(RING_ARROWS):\r
                angle = 2 * math.pi * k / RING_ARROWS\r
                px, py = x + CIRCLE_RADIUS * math.cos(angle), y + CIRCLE_RADIUS * math.sin(angle)\r
                ring.append([round(px, 6), round(py, 6), round(P(px, py), 6), round(Q(px, py), 6)])\r
            numbers = [div(x, y), spin(x, y), flux * step / area, circulation * step / area]\r
        except (ValueError, ZeroDivisionError, OverflowError, TypeError):\r
            return None\r
        if not all(math.isfinite(number) for number in numbers):\r
            return None\r
        return {\r
            "divergence": round(float(numbers[0]), 6),\r
            "curl": round(float(numbers[1]), 6),\r
            "flux": round(numbers[2], 6),\r
            "circulation": round(numbers[3], 6),\r
            "ring": ring,\r
        }\r
\r
    corners = [-PICTURE_HALF_WIDTH, PICTURE_HALF_WIDTH]\r
    return {\r
        "ok": True,\r
        "operation": "curlPicture",\r
        "arrows": field_arrows(field, variables, corners, corners),\r
        "values": values,\r
        "radius": CIRCLE_RADIUS,\r
        "points": [[at(x, y) for x in values] for y in values],\r
    }\r
`,"./python/mathlab/curves.py":`"""Parametric and polar curves: the slope, arc length, and area.\r
\r
A parametric curve is x = x(t), y = y(t) for a ≤ t ≤ b. A polar curve\r
r = r(θ) is the parametric curve x = r cos θ, y = r sin θ with θ as the\r
parameter, so both use the same slope and length formulas. Their areas\r
differ: ∫ y dx under a parametric curve, ½∫ r² dθ inside a polar one.\r
\r
Arc length integrands, √((dx/dt)² + (dy/dt)²), rarely have antiderivatives,\r
so only the textbook rules are tried (the general algorithms can run for\r
minutes); textbook examples are built so that the square root simplifies,\r
often with a half-angle identity. When no exact length is found, it is\r
computed numerically and labeled that way.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.antiderivatives import find_antiderivative\r
from mathlab.checks import numeric_function\r
from mathlab.definite import evaluate_between, parse_bound\r
from mathlab.double import antiderivative_step\r
from mathlab.expressions import THETA, T, InputError, to_latex\r
from mathlab.latex_input import latex_to_text\r
from mathlab.parsing import constants_in, parse_function\r
from mathlab.progress import report\r
from mathlab.region import real_number\r
from mathlab.steps import make_step, separate\r
\r
CHECK_DIGITS = 15\r
CHECK_TOLERANCE = mpmath.mpf("1e-9")\r
GRAPH_POINTS = 401\r
# An exact arc length is tried only for integrands with at most this many\r
# operations. Textbook ones are short once simplified (measured: 4 for a\r
# cycloid arch's 2|sin(t/2)|, 9 for the cardioid's, at most 9 in all); the\r
# speed of ⟨1 + t³, te⁻ᵗ, sin 2t⟩ has 15, and the textbook rules spent six\r
# seconds on it before failing.\r
EXACT_LENGTH_LIMIT = 12\r
\r
\r
def parse_curve_function(text, name, parameter):\r
    if not isinstance(text, str) or text.strip() == "":\r
        raise InputError(f"Enter {name}.")\r
    try:\r
        function = parse_function(latex_to_text(text), (parameter,))\r
    except InputError as error:\r
        raise InputError(f"{name}: {error}") from error\r
    constants = constants_in(function, (parameter,))\r
    if constants:\r
        raise InputError(\r
            f"{name} must use only {to_text(parameter)}, so the answers are numbers. "\r
            f"Remove {', '.join(str(constant) for constant in constants)}."\r
        )\r
    return function\r
\r
\r
def to_text(parameter):\r
    return "θ" if parameter == THETA else "t"\r
\r
\r
def parse_interval(lower_text, upper_text, parameter):\r
    low, high = (\r
        parse_bound(text, f"{name} {to_text(parameter)}")\r
        for text, name in ((lower_text, "starting"), (upper_text, "ending"))\r
    )\r
    if low.is_infinite or high.is_infinite:\r
        raise InputError("The interval must be finite, so the curve has a beginning and an end.")\r
    if not (high - low).is_positive:\r
        raise InputError(f"The starting {to_text(parameter)} must be less than the ending one.")\r
    return low, high\r
\r
\r
def latex_value(value):\r
    """value in LaTeX, with a decimal after it when it isn't a whole number or fraction."""\r
    text = to_latex(value)\r
    if not value.is_Rational:\r
        number = sympy.N(value, 15)\r
        if number.is_real:\r
            text += rf" \\approx {mpmath.nstr(mpmath.mpf(str(number)), 6)}"\r
    return text\r
\r
\r
# ---------------------------------------------------------------- the slope\r
\r
\r
def slope_steps(curve):\r
    """dy/dx and d²y/dx², and the slope at the chosen point if there is one."""\r
    p, dxdt, dydt = curve["parameter"], curve["dxdt"], curve["dydt"]\r
    name = to_latex(p)\r
    slope = sympy.simplify(dydt / dxdt)\r
    if curve["kind"] == "polar":\r
        r, drdtheta = curve["r"], sympy.diff(curve["r"], p)\r
        slope_step = make_step(\r
            "Slope of a polar curve",\r
            r"A polar curve is the parametric curve $x = r\\cos\\theta$, $y = r\\sin\\theta$, with "\r
            r"$\\theta$ as the parameter. Differentiate both with the product rule, then divide.",\r
            [\r
                r"\\frac{dy}{dx} = \\frac{dy/d\\theta}{dx/d\\theta} = "\r
                r"\\frac{\\frac{dr}{d\\theta}\\sin\\theta + r\\cos\\theta}"\r
                r"{\\frac{dr}{d\\theta}\\cos\\theta - r\\sin\\theta}",\r
                rf"\\frac{{\\left({to_latex(drdtheta)}\\right)\\sin\\theta + \\left({to_latex(r)}\\right)\\cos\\theta}}"\r
                rf"{{\\left({to_latex(drdtheta)}\\right)\\cos\\theta - \\left({to_latex(r)}\\right)\\sin\\theta}}",\r
                to_latex(slope),\r
            ],\r
        )\r
    else:\r
        slope_step = make_step(\r
            "Slope of a parametric curve",\r
            rf"By the chain rule, $\\frac{{dy}}{{d{name}}} = \\frac{{dy}}{{dx}} \\cdot \\frac{{dx}}{{d{name}}}$, "\r
            rf"so wherever $\\frac{{dx}}{{d{name}}} \\ne 0$, divide.",\r
            [\r
                rf"\\frac{{dy}}{{dx}} = \\frac{{dy/d{name}}}{{dx/d{name}}}",\r
                rf"\\frac{{{to_latex(dydt)}}}{{{to_latex(dxdt)}}}",\r
                to_latex(slope),\r
            ],\r
        )\r
    second = sympy.simplify(sympy.diff(slope, p) / dxdt)\r
    second_step = make_step(\r
        "Second derivative of a parametric curve",\r
        rf"$\\frac{{d^2y}}{{dx^2}}$ is the derivative of $\\frac{{dy}}{{dx}}$ with respect to $x$, "\r
        rf"so differentiate the slope with respect to \${name}$ and divide by "\r
        rf"$\\frac{{dx}}{{d{name}}}$ again.",\r
        [\r
            rf"\\frac{{d^2y}}{{dx^2}} = \\frac{{\\frac{{d}}{{d{name}}}\\left(\\frac{{dy}}{{dx}}\\right)}}{{dx/d{name}}}",\r
            to_latex(second),\r
        ],\r
    )\r
    results = [\r
        {"label": "Slope", "latex": rf"\\frac{{dy}}{{dx}} = {to_latex(slope)}"},\r
        {"label": "Second derivative", "latex": rf"\\frac{{d^2y}}{{dx^2}} = {to_latex(second)}"},\r
    ]\r
    steps = [slope_step, second_step]\r
    if curve["at"] is not None:\r
        step, result = tangent_at(curve, curve["at"])\r
        steps.append(step)\r
        results.append(result)\r
    return steps, results\r
\r
\r
def tangent_at(curve, at):\r
    p = curve["parameter"]\r
    name = to_latex(p)\r
    x0, y0 = (sympy.simplify(coordinate.subs(p, at)) for coordinate in (curve["x"], curve["y"]))\r
    dx0, dy0 = (sympy.simplify(derivative.subs(p, at)) for derivative in (curve["dxdt"], curve["dydt"]))\r
    curve["point"] = (x0, y0, dx0, dy0)\r
    point = rf"\\left({to_latex(x0)}, {to_latex(y0)}\\right)"\r
    at_text = rf"{name} = {to_latex(at)}"\r
    if dx0 == 0 and dy0 == 0:\r
        explanation = rf"Both $\\frac{{dx}}{{d{name}}}$ and $\\frac{{dy}}{{d{name}}}$ are $0$ here, so the formula gives $\\frac{{0}}{{0}}$ and doesn't decide the slope."\r
        latex = r"\\frac{dy}{dx} \\text{ is undefined } \\left(\\tfrac{0}{0}\\right)"\r
    elif dx0 == 0:\r
        explanation = rf"$\\frac{{dx}}{{d{name}}} = 0$ but $\\frac{{dy}}{{d{name}}} \\ne 0$: the curve moves straight up or down here, so the tangent is vertical."\r
        latex = r"\\text{vertical tangent}"\r
    else:\r
        value = sympy.simplify(dy0 / dx0)\r
        explanation = (\r
            rf"Substitute \${to_latex(at)}$ for \${name}$ in $\\frac{{dy}}{{dx}}$. The curve is at "\r
            rf"\${point}$ there."\r
        )\r
        latex = rf"\\frac{{dy}}{{dx}} = {latex_value(value)}"\r
        if value == 0:\r
            explanation += " The slope is $0$, so the tangent is horizontal."\r
    # One chain: the slope at the point, the quotient of the rates there, its value.\r
    math = (\r
        [\r
            rf"\\left.\\frac{{dy}}{{dx}}\\right|_{{{at_text}}}",\r
            rf"\\frac{{{to_latex(dy0)}}}{{{to_latex(dx0)}}}",\r
            latex_value(sympy.simplify(dy0 / dx0)),\r
        ]\r
        if dx0 != 0\r
        else [latex]\r
    )\r
    step = make_step("Slope at a point", explanation, math)\r
    return step, {"label": "Slope at the point", "latex": rf"{at_text}: \\quad {latex}"}\r
\r
\r
# ------------------------------------------------------------ the arc length\r
\r
\r
def half_angle_form(speed_squared, parameter):\r
    """(c, g, identity) with √(speed²) = c |g|, from a half-angle identity, or None.\r
\r
    1 − cos u = 2 sin²(u/2), 1 + cos u = 2 cos²(u/2), and\r
    1 ± sin u = (sin(u/2) ± cos(u/2))², each times a positive constant A.\r
    """\r
    a = sympy.Wild("a", exclude=[parameter])\r
    b = sympy.Wild("b", exclude=[parameter])\r
    u = sympy.Wild("u")\r
    for trig in (sympy.cos, sympy.sin):\r
        match = sympy.expand(speed_squared).match(a + b * trig(u))\r
        if not match or match[b] == 0 or not match[u].has(parameter) or not match[a].is_positive:\r
            continue\r
        amount, coefficient, angle = match[a], match[b], match[u]\r
        half = angle / 2\r
        if trig is sympy.cos and coefficient == -amount:\r
            return sympy.sqrt(2 * amount), sympy.sin(half), rf"1 - \\cos u = 2\\sin^2\\frac{{u}}{{2}}"\r
        if trig is sympy.cos and coefficient == amount:\r
            return sympy.sqrt(2 * amount), sympy.cos(half), rf"1 + \\cos u = 2\\cos^2\\frac{{u}}{{2}}"\r
        if trig is sympy.sin and coefficient == amount:\r
            return (\r
                sympy.sqrt(amount),\r
                sympy.sin(half) + sympy.cos(half),\r
                r"1 + \\sin u = \\left(\\sin\\frac{u}{2} + \\cos\\frac{u}{2}\\right)^2",\r
            )\r
        if trig is sympy.sin and coefficient == -amount:\r
            return (\r
                sympy.sqrt(amount),\r
                sympy.sin(half) - sympy.cos(half),\r
                r"1 - \\sin u = \\left(\\sin\\frac{u}{2} - \\cos\\frac{u}{2}\\right)^2",\r
            )\r
    return None\r
\r
\r
def sign_change_points(integrand, parameter, low, high):\r
    """Where the inside of each |·| in integrand is 0 strictly between low and high."""\r
    points = set()\r
    for absolute in integrand.atoms(sympy.Abs):\r
        zeros = sympy.solveset(absolute.args[0], parameter, sympy.Interval.open(low, high))\r
        if zeros is sympy.S.EmptySet:\r
            continue  # No sign change inside the interval.\r
        if not isinstance(zeros, sympy.FiniteSet):\r
            return None\r
        points.update(zeros)\r
    return sorted(points, key=lambda point: float(sympy.N(point)))\r
\r
\r
def without_absolute_values(integrand, parameter, low, high):\r
    """integrand on (low, high), where no |·| inside changes sign, without the |·|."""\r
    middle = (low + high) / 2\r
    replacements = {}\r
    for absolute in integrand.atoms(sympy.Abs):\r
        inside = absolute.args[0]\r
        sign = 1 if float(sympy.N(inside.subs(parameter, middle))) >= 0 else -1\r
        replacements[absolute] = sign * inside\r
    return integrand.xreplace(replacements)\r
\r
\r
def integrate_piece(integrand, parameter, low, high, general=False):\r
    """∫ integrand from low to high: the step and the value. Without general,\r
    only the textbook rules are tried, and InputError means they found no\r
    antiderivative."""\r
    antiderivative, _, steps, _ = find_antiderivative(integrand, parameter, general=general)\r
    math, value = evaluate_between(integrand, antiderivative, low, high, parameter)\r
    step = make_step(\r
        "Fundamental Theorem of Calculus",\r
        r"Find an antiderivative and subtract its values at the ends of the interval.",\r
        math,\r
        [antiderivative_step(integrand, parameter, antiderivative, steps)],\r
    )\r
    return step, value\r
\r
\r
def arc_length(curve):\r
    """The arc length: its step, its result for display, its check, and its exact\r
    value (None when it was only computed numerically)."""\r
    p, (low, high) = curve["parameter"], curve["interval"]\r
    name = to_latex(p)\r
    if curve["kind"] == "polar":\r
        r = curve["r"]\r
        speed_squared = sympy.simplify(r**2 + sympy.diff(r, p) ** 2)\r
        formula = (\r
            rf"L = \\int_{{{to_latex(low)}}}^{{{to_latex(high)}}} \\sqrt{{r^2 + \\left(\\frac{{dr}}{{d\\theta}}\\right)^2}}\\, d\\theta"\r
        )\r
        explanation = (\r
            r"For a polar curve, $\\left(\\frac{dx}{d\\theta}\\right)^2 + \\left(\\frac{dy}{d\\theta}\\right)^2 "\r
            r"= r^2 + \\left(\\frac{dr}{d\\theta}\\right)^2$, so the length is the integral of its square "\r
            r"root."\r
        )\r
    elif curve["kind"] == "space":\r
        speed_squared = sympy.simplify(curve["dxdt"] ** 2 + curve["dydt"] ** 2 + curve["dzdt"] ** 2)\r
        formula = (\r
            rf"L = \\int_{{{to_latex(low)}}}^{{{to_latex(high)}}} |\\mathbf{{r}}'({name})|\\, d{name} = "\r
            rf"\\int_{{{to_latex(low)}}}^{{{to_latex(high)}}} \\sqrt{{x'^2 + y'^2 + z'^2}}\\, d{name}"\r
        )\r
        explanation = (\r
            rf"Over a short time $d{name}$ the point moves $\\sqrt{{dx^2 + dy^2 + dz^2}}$ (the "\r
            rf"Pythagorean theorem in space), so the length is the integral of the speed "\r
            rf"$|\\mathbf{{r}}'({name})|$."\r
        )\r
    else:\r
        speed_squared = sympy.simplify(curve["dxdt"] ** 2 + curve["dydt"] ** 2)\r
        formula = (\r
            rf"L = \\int_{{{to_latex(low)}}}^{{{to_latex(high)}}} \\sqrt{{\\left(\\frac{{dx}}{{d{name}}}\\right)^2 + \\left(\\frac{{dy}}{{d{name}}}\\right)^2}}\\, d{name}"\r
        )\r
        explanation = (\r
            rf"Over a short time $d{name}$ the point moves $\\sqrt{{dx^2 + dy^2}}$ (the Pythagorean "\r
            rf"theorem), so the length is the integral of its speed, $\\sqrt{{\\left(\\frac{{dx}}{{d{name}}}\\right)^2 + \\left(\\frac{{dy}}{{d{name}}}\\right)^2}}$."\r
        )\r
    substeps = []\r
    integrand = sympy.sqrt(speed_squared)\r
    form = half_angle_form(speed_squared, p)\r
    if form is not None:\r
        constant, inside, identity = form\r
        integrand = constant * sympy.Abs(inside)\r
        substeps.append(\r
            make_step(\r
                "Half-angle identity",\r
                rf"Use \${identity}$ to write the expression under the root as a perfect square. "\r
                r"The root of a square is an absolute value: $\\sqrt{g^2} = |g|$.",\r
                [rf"\\sqrt{{{to_latex(speed_squared)}}}", to_latex(integrand)],\r
            )\r
        )\r
    else:\r
        # Textbook curves are often built so that the speed squared is a\r
        # perfect square, like e^(2t) + e^(-2t) + 2 = (e^t + e^(-t))², which\r
        # factoring reveals. SymPy's simplify writes that one as\r
        # 2 cosh(2t) + 2, so it is also factored in exponentials.\r
        factored = min(\r
            (\r
                sympy.sqrt(sympy.factor(form))\r
                for form in (speed_squared, speed_squared.rewrite(sympy.exp))\r
            ),\r
            key=sympy.count_ops,\r
        )\r
        if sympy.count_ops(factored) < sympy.count_ops(integrand):\r
            integrand = factored\r
            substeps.append(\r
                make_step(\r
                    "Perfect square",\r
                    r"The expression under the root factors into a perfect square (times a square), "\r
                    r"so the root simplifies: $\\sqrt{g^2} = |g|$, which is just $g$ where $g > 0$.",\r
                    [rf"\\sqrt{{{to_latex(speed_squared)}}}", to_latex(integrand)],\r
                )\r
            )\r
    math = [formula, to_latex(sympy.Integral(integrand, (p, low, high)))]\r
    points = sign_change_points(integrand, p, low, high)\r
    ends = [low, *(points or []), high]\r
    value = None\r
    # Long integrands are left to numerical integration: the textbook rules can\r
    # spend many seconds on them and practically never succeed.\r
    if points is not None and sympy.count_ops(integrand) <= EXACT_LENGTH_LIMIT:\r
        piece_steps = []\r
        if points:\r
            piece_steps.append(\r
                make_step(\r
                    "Split where the sign changes",\r
                    r"$|g| = g$ where $g \\ge 0$ and $|g| = -g$ where $g < 0$, so split the interval "\r
                    rf"where the expression inside $|\\cdot|$ is $0$: at \${', '.join(to_latex(point) for point in points)}$.",\r
                    [],\r
                )\r
            )\r
        try:\r
            pieces = []\r
            for piece_low, piece_high in zip(ends, ends[1:]):\r
                piece = without_absolute_values(integrand, p, piece_low, piece_high)\r
                step, piece_value = integrate_piece(piece, p, piece_low, piece_high)\r
                piece_steps.append(step)\r
                pieces.append(piece_value)\r
            value = sympy.simplify(sum(pieces))\r
            math.append(latex_value(value))\r
            substeps.extend(piece_steps)\r
        except InputError:\r
            value = None\r
    as_numeric = numeric_function(sympy.sqrt(speed_squared), (p,))\r
    # Integrated piece by piece too: across a kink, where |g| turns at 0,\r
    # numerical integration loses accuracy.\r
    numeric = numerical_integral(as_numeric, ends)\r
    if value is None:\r
        if numeric is None:\r
            raise InputError("The arc length couldn't be computed, even numerically.")\r
        shown = mpmath.nstr(numeric, 10)\r
        math.append(rf"\\approx {shown}")\r
        note = (\r
            "No antiderivative was found with the textbook rules (most arc length integrals "\r
            "have none), so the length was computed numerically."\r
        )\r
        substeps.append(make_step("Numerical integration", note, []))\r
        check = numerical_cross_check(as_numeric, ends, numeric, shown)\r
        result = rf"L \\approx {shown}"\r
    else:\r
        check = compare("integration", numeric, value)\r
        result = rf"L = {latex_value(value)}"\r
    step = make_step("Arc length", explanation, math, substeps)\r
    return step, {"label": "Arc length", "latex": result}, check, value\r
\r
\r
# ------------------------------------------------------------------ the area\r
\r
\r
def area(curve):\r
    """The area: its step, its result for display, its check, and its exact value."""\r
    p, (low, high) = curve["parameter"], curve["interval"]\r
    name = to_latex(p)\r
    if curve["kind"] == "polar":\r
        integrand = sympy.simplify(curve["r"] ** 2 / 2)\r
        rule = "Area of a polar region"\r
        explanation = (\r
            r"The region swept by the radius from $\\theta = a$ to $\\theta = b$ is made of thin "\r
            r"sectors, each of area $\\frac{1}{2} r^2 \\, d\\theta$ (a circle's sector of angle "\r
            r"$d\\theta$), so $A = \\frac{1}{2}\\int_a^b r^2 \\, d\\theta$."\r
        )\r
        formula = rf"A = \\frac{{1}}{{2}}\\int_{{{to_latex(low)}}}^{{{to_latex(high)}}} r^2 \\, d\\theta"\r
        label = "Area swept by the radius"\r
    else:\r
        integrand = sympy.simplify(curve["y"] * curve["dxdt"])\r
        rule = "Area under a parametric curve"\r
        explanation = (\r
            rf"The area between a curve and the $x$-axis is $\\int y\\, dx$. With $dx = \\frac{{dx}}{{d{name}}}\\, d{name}$ "\r
            rf"it becomes an integral in \${name}$. It is a signed area: a stretch counts as negative "\r
            r"where exactly one of these holds: the curve is below the axis, or it runs right to left."\r
        )\r
        formula = rf"A = \\int y \\, dx = \\int_{{{to_latex(low)}}}^{{{to_latex(high)}}} y \\, \\frac{{dx}}{{d{name}}} \\, d{name}"\r
        label = "Area under the curve"\r
    # Area integrands are polynomials and powers of trig functions, which the\r
    # general algorithms handle quickly.\r
    step, value = integrate_piece(integrand, p, low, high, general=True)\r
    value = sympy.simplify(value)\r
    as_numeric = numeric_function(integrand, (p,))\r
    check = compare("integration", numerical_integral(as_numeric, [low, high]), value)\r
    step = make_step(\r
        rule,\r
        explanation,\r
        [formula, to_latex(sympy.Integral(integrand, (p, low, high))), latex_value(value)],\r
        [step],\r
    )\r
    return step, {"label": label, "latex": rf"A = {latex_value(value)}"}, check, value\r
\r
\r
# ------------------------------------------------------------------ checking\r
\r
\r
def numerical_integral(as_numeric, points, method="tanh-sinh"):\r
    """The integral of as_numeric over [points[0], points[-1]], one piece between\r
    each pair of neighboring points, by mpmath's tanh-sinh or Gauss-Legendre\r
    quadrature."""\r
    with mpmath.workdps(CHECK_DIGITS):\r
        try:\r
            value = mpmath.quad(\r
                lambda point: real_number(as_numeric(point)),\r
                [mpmath.mpf(str(sympy.N(point, CHECK_DIGITS))) for point in points],\r
                method=method,\r
            )\r
        except Exception:  # Numerical integration fails in many ways; all mean "no value".\r
            return None\r
    return None if isinstance(value, mpmath.mpc) else value\r
\r
\r
def numerical_cross_check(as_numeric, points, numeric, shown):\r
    """A length with no exact form is checked by computing it again with a\r
    different method: tanh-sinh and Gauss-Legendre quadrature place their points\r
    and weigh them differently, so a mistake in one is very unlikely to repeat\r
    in the other."""\r
    other = numerical_integral(as_numeric, points, method="gauss-legendre")\r
    if other is not None and abs(other - numeric) <= CHECK_TOLERANCE * max(1, abs(numeric)):\r
        return {\r
            "status": "numerical",\r
            "detail": f"There is no exact form, so the length was computed numerically: two "\r
            f"different methods (tanh-sinh and Gauss–Legendre quadrature) agree on \${shown}$.",\r
        }\r
    return {\r
        "status": "unchecked",\r
        "detail": "There is no exact form, and two different numerical methods didn't agree "\r
        "closely enough to confirm the decimal.",\r
    }\r
\r
\r
def compare(kind, numeric, exact):\r
    if numeric is None:\r
        return {"status": "unchecked", "detail": "The answer couldn't be checked numerically."}\r
    with mpmath.workdps(CHECK_DIGITS):\r
        expected = mpmath.mpmathify(sympy.N(exact, CHECK_DIGITS))\r
        shown = mpmath.nstr(numeric, 10).removesuffix(".0")\r
        if isinstance(expected, mpmath.mpc):\r
            return {"status": "unchecked", "detail": "The answer couldn't be checked numerically."}\r
        if abs(numeric - expected) <= CHECK_TOLERANCE * max(1, abs(expected)):\r
            return {\r
                "status": "verified",\r
                "detail": f"A numerical {kind} gives \${shown}$, matching the exact answer.",\r
            }\r
    return {\r
        "status": "failed",\r
        "detail": f"A numerical {kind} gives \${shown}$, which doesn't match. Treat this answer with caution.",\r
    }\r
\r
\r
# ------------------------------------------------------------------ the graph\r
\r
\r
def graph_samples(curve):\r
    p, (low, high) = curve["parameter"], curve["interval"]\r
    x_at, y_at = (numeric_function(coordinate, (p,)) for coordinate in (curve["x"], curve["y"]))\r
    a, b = float(sympy.N(low)), float(sympy.N(high))\r
    parameters = [a + (b - a) * index / (GRAPH_POINTS - 1) for index in range(GRAPH_POINTS)]\r
\r
    def value(function, point):\r
        try:\r
            number = real_number(mpmath.mpmathify(function(mpmath.mpf(point))))\r
        except Exception:  # Undefined points raise many error types; all mean "no point here".\r
            return None\r
        if isinstance(number, mpmath.mpc) or not mpmath.isfinite(number):\r
            return None\r
        return round(float(number), 6)\r
\r
    xs = [value(x_at, point) for point in parameters]\r
    ys = [value(y_at, point) for point in parameters]\r
    graph = {"x": xs, "y": ys, "point": None, "tangent": None, "kind": curve["kind"]}\r
    if curve.get("point"):\r
        x0, y0, dx0, dy0 = (float(sympy.N(part)) for part in curve["point"])\r
        graph["point"] = [x0, y0]\r
        speed = (dx0**2 + dy0**2) ** 0.5\r
        if speed > 0:\r
            # A tangent segment as long as a fifth of the curve's width or height.\r
            spread = max(\r
                (max(v for v in values if v is not None) - min(v for v in values if v is not None))\r
                for values in (xs, ys)\r
            )\r
            reach = 0.2 * spread / speed\r
            graph["tangent"] = {\r
                "x": [x0 - reach * dx0, x0 + reach * dx0],\r
                "y": [y0 - reach * dy0, y0 + reach * dy0],\r
            }\r
    return graph\r
\r
\r
# ------------------------------------------------- the lesson picture: a trace\r
\r
TRACE_STEPS = 120\r
\r
\r
def trace(request):\r
    """A point moving along the curve: for each of TRACE_STEPS + 1 parameter\r
    values, the point, its velocity (dx/dt, dy/dt), and the length traced and\r
    area swept so far, computed numerically piece by piece."""\r
    curve = curve_from_request(request)\r
    p, (low, high) = curve["parameter"], curve["interval"]\r
    functions = {\r
        name: numeric_function(curve[name], (p,)) for name in ("x", "y", "dxdt", "dydt")\r
    }\r
    speed = numeric_function(sympy.sqrt(curve["dxdt"] ** 2 + curve["dydt"] ** 2), (p,))\r
    if curve["kind"] == "polar":\r
        sweep = numeric_function(curve["r"] ** 2 / 2, (p,))\r
    else:\r
        sweep = numeric_function(curve["y"] * curve["dxdt"], (p,))\r
    a, b = float(sympy.N(low)), float(sympy.N(high))\r
    parameters = [a + (b - a) * index / TRACE_STEPS for index in range(TRACE_STEPS + 1)]\r
\r
    def number(function, point):\r
        try:\r
            value = real_number(mpmath.mpmathify(function(mpmath.mpf(point))))\r
        except Exception:  # Undefined points raise many error types; all mean "no value".\r
            return None\r
        if isinstance(value, mpmath.mpc) or not mpmath.isfinite(value):\r
            return None\r
        return round(float(value), 6)\r
\r
    length = area_so_far = 0.0\r
    samples = []\r
    for index, point in enumerate(parameters):\r
        if index > 0:\r
            piece = [parameters[index - 1], point]\r
            length += float(numerical_integral(speed, piece) or 0)\r
            area_so_far += float(numerical_integral(sweep, piece) or 0)\r
        samples.append(\r
            {\r
                "parameter": round(point, 6),\r
                **{name: number(function, point) for name, function in functions.items()},\r
                "length": round(length, 6),\r
                "area": round(area_so_far, 6),\r
            }\r
        )\r
    return {\r
        "ok": True,\r
        "operation": "trace",\r
        "kind": curve["kind"],\r
        "samples": samples,\r
        "curve": graph_samples(curve),\r
    }\r
\r
\r
# ---------------------------------------------------------------- the request\r
\r
\r
def build_curve(kind, x, y, r, interval, at=None):\r
    """Everything the steps need about a curve. For a polar curve, x and y are\r
    r cos θ and r sin θ; the parameter is θ for a polar curve and t otherwise."""\r
    parameter = THETA if kind == "polar" else T\r
    return {\r
        "kind": kind,\r
        "parameter": parameter,\r
        "x": x,\r
        "y": y,\r
        "r": r,\r
        "dxdt": sympy.diff(x, parameter),\r
        "dydt": sympy.diff(y, parameter),\r
        "interval": interval,\r
        "at": at,\r
        "point": None,\r
    }\r
\r
\r
def curve_from_request(request):\r
    """The curve a request describes: its kind, its function(s) as LaTeX, its\r
    interval, and an optional parameter value for a tangent."""\r
    kind = request.get("curveKind")\r
    if kind not in ("parametric", "polar"):\r
        raise InputError("Choose a parametric curve or a polar curve.")\r
    parameter = THETA if kind == "polar" else T\r
    if kind == "polar":\r
        r = parse_curve_function(request.get("expression"), "r(θ)", parameter)\r
        x, y = r * sympy.cos(parameter), r * sympy.sin(parameter)\r
    else:\r
        r = None\r
        x = parse_curve_function(request.get("xExpression"), "x(t)", parameter)\r
        y = parse_curve_function(request.get("yExpression"), "y(t)", parameter)\r
    low, high = parse_interval(request.get("lower"), request.get("upper"), parameter)\r
    at_text = request.get("at")\r
    at = None\r
    if isinstance(at_text, str) and at_text.strip():\r
        at = parse_bound(at_text, f"tangent's {to_text(parameter)}")\r
        if at.is_infinite:\r
            raise InputError(f"The tangent's {to_text(parameter)} must be a number.")\r
    return build_curve(kind, x, y, r, (low, high), at)\r
\r
\r
def analyze_curve(request):\r
    curve = curve_from_request(request)\r
    parameter, (low, high) = curve["parameter"], curve["interval"]\r
    if curve["kind"] == "polar":\r
        curve_latex = rf"r = {to_latex(curve['r'])}"\r
    else:\r
        curve_latex = rf"x = {to_latex(curve['x'])}, \\quad y = {to_latex(curve['y'])}"\r
    name = to_latex(parameter)\r
    report("Finding the slope…")\r
    steps, results = slope_steps(curve)\r
    report("Finding the arc length…")\r
    length_step, length_result, length_check, _ = arc_length(curve)\r
    report("Finding the area…")\r
    area_step, area_result, area_check, _ = area(curve)\r
    return {\r
        "ok": True,\r
        "operation": "curve",\r
        "curveLatex": rf"{curve_latex}, \\quad {to_latex(low)} \\le {name} \\le {to_latex(high)}",\r
        "results": [*results, length_result, area_result],\r
        "checks": [\r
            {"label": "Arc length", "check": length_check},\r
            {"label": "Area", "check": area_check},\r
        ],\r
        "steps": [*steps, length_step, area_step],\r
        "graph": graph_samples(curve),\r
    }\r
`,"./python/mathlab/definite.py":`"""Definite integrals, proper and improper.\r
\r
A proper integral is F(b) − F(a) by the Fundamental Theorem of Calculus. An\r
improper one (an infinite bound, or a point where f breaks down) is split so\r
each piece has one problem end, and that end becomes a limit; the integral\r
converges only if every limit is finite. Answers are checked independently:\r
convergent values against a high-precision numerical integration, divergence\r
against SymPy's own definite integration.\r
"""\r
\r
import re\r
\r
import mpmath\r
import sympy\r
from sympy import AccumBounds\r
from sympy.calculus.util import continuous_domain\r
\r
from mathlab.antiderivatives import NoAntiderivative, find_antiderivative\r
from mathlab.checks import numeric_function, plot_value, real_value\r
from mathlab.expressions import X, InputError, to_latex\r
from mathlab.latex_input import latex_to_text\r
from mathlab.numerical import no_formula_step, numerical_answer_check, one_variable_value, shown\r
from mathlab.parsing import constants_in, parse_function\r
from mathlab.progress import report\r
from mathlab.steps import make_step\r
\r
CHECK_DIGITS = 30\r
# The exact answer and the numerical integration must agree this closely.\r
CHECK_TOLERANCE = mpmath.mpf("1e-10")\r
GRAPH_POINT_COUNT = 401\r
# How far the graph reaches toward an infinite bound.\r
GRAPH_REACH = 10\r
# The moving bound in a limit.\r
T = sympy.Symbol("t", real=True)\r
SIGNED_INFINITY = re.compile(r"^\\s*([+-]?)\\s*(\\\\infty|∞|oo|inf|infinity)\\s*$", re.IGNORECASE)\r
INFINITY = re.compile(r"\\\\infty|∞|\\b(oo|inf|infinity)\\b", re.IGNORECASE)\r
\r
\r
def parse_bound(text, name):\r
    """A bound typed in the math box: an exact real number, ∞, or −∞."""\r
    if not isinstance(text, str) or text.strip() == "":\r
        raise InputError(f"Enter the {name} bound.")\r
    infinite = SIGNED_INFINITY.match(text)\r
    if infinite:\r
        return -sympy.oo if infinite.group(1) == "-" else sympy.oo\r
    if INFINITY.search(text):\r
        raise InputError(f"The {name} bound: use ∞ or −∞ on its own, or a number.")\r
    try:\r
        bound = parse_function(latex_to_text(text), ())\r
    except InputError as error:\r
        raise InputError(f"The {name} bound: {error}") from error\r
    if bound.free_symbols or bound.is_real is not True or bound.is_finite is not True:\r
        raise InputError(\r
            f"The {name} bound must be a number (like 0, 1/2, π, or π/2), ∞, or −∞."\r
        )\r
    return bound\r
\r
\r
def bound_text(bound):\r
    """A bound for plain text, like 1, π/2, ∞, or −∞."""\r
    if bound == sympy.oo:\r
        return "∞"\r
    if bound == -sympy.oo:\r
        return "−∞"\r
    return str(bound).replace("pi", "π").replace("-", "−")\r
\r
\r
def problem_points(function, low, high):\r
    """The finite points of [low, high] where f isn't continuous, in order."""\r
    report("Looking for points where the function breaks down…")\r
    interval = sympy.Interval(low, high)\r
    try:\r
        gaps = sympy.Complement(interval, continuous_domain(function, X, interval))\r
    except Exception:  # SymPy can't always tell; the independent check still guards the answer.\r
        return []\r
    if gaps == sympy.S.EmptySet:\r
        return []\r
    if not isinstance(gaps, sympy.FiniteSet):\r
        raise InputError(\r
            f"The function isn't defined, as a real number, on part of the interval from "\r
            f"{bound_text(low)} to {bound_text(high)}, so this integral has no value."\r
        )\r
    return sorted(gaps, key=float)\r
\r
\r
def regular_point_between(start, end):\r
    """A point strictly inside (start, end), for splitting a piece in two."""\r
    if start == -sympy.oo and end == sympy.oo:\r
        return sympy.Integer(0)\r
    if start == -sympy.oo:\r
        return end - 1\r
    if end == sympy.oo:\r
        return start + 1\r
    return (start + end) / 2\r
\r
\r
def split_into_pieces(low, high, points):\r
    """Pieces of [low, high], each with at most one problem end."""\r
    cuts = [low, *[point for point in points if low < point < high], high]\r
\r
    def is_problem(end):\r
        return end.is_infinite or end in points\r
\r
    pieces = []\r
    for start, end in zip(cuts, cuts[1:]):\r
        if is_problem(start) and is_problem(end):\r
            middle = regular_point_between(start, end)\r
            pieces += [(start, middle), (middle, end)]\r
        else:\r
            pieces.append((start, end))\r
    return pieces\r
\r
\r
def endpoint_value(antiderivative, point, direction, variable=X):\r
    """F at a regular end, approaching from inside the piece if F isn't defined right there."""\r
    value = antiderivative.subs(variable, point)\r
    if value.has(sympy.nan, sympy.zoo) or value.is_finite is False:\r
        value = sympy.limit(antiderivative, variable, point, direction)\r
    return value\r
\r
\r
def subtracted_latex(value):\r
    """A value after a minus sign, in parentheses when it is a sum or negative."""\r
    latex = to_latex(value)\r
    if isinstance(value, sympy.Add) or value.could_extract_minus_sign():\r
        return rf"\\left({latex}\\right)"\r
    return latex\r
\r
\r
def limit_of(antiderivative, point, direction):\r
    """The one-sided limit of F at a problem end, or why it doesn't exist.\r
\r
    Returns (value, reason): reason is None for a finite limit; otherwise it\r
    says why the piece diverges, and value is ±∞, or None if the limit\r
    doesn't exist.\r
    """\r
    if point.is_infinite:\r
        value = sympy.limit(antiderivative, X, point)\r
    else:\r
        value = sympy.limit(antiderivative, X, point, direction)\r
    if isinstance(value, sympy.Limit) or value.has(sympy.Limit):\r
        raise InputError("SymPy couldn't work out a limit this integral needs.")\r
    if isinstance(value, AccumBounds) or value.has(sympy.nan, sympy.zoo):\r
        return None, "$F(t)$ keeps oscillating and has no limit"\r
    if value.is_infinite:\r
        return value, rf"$F(t) \\to {to_latex(value)}$"\r
    return value, None\r
\r
\r
def limit_latex(point, direction):\r
    target = to_latex(point) if point.is_infinite else f"{to_latex(point)}^{{{direction}}}"\r
    return rf"\\lim_{{t \\to {target}}}"\r
\r
\r
def improper_piece(function, antiderivative, start, end, points):\r
    """One piece with a problem end: the step, and its value (None if it diverges)."""\r
    upper_is_problem = end.is_infinite or end in points\r
    moving, fixed = (end, start) if upper_is_problem else (start, end)\r
    direction = "-" if upper_is_problem else "+"\r
    side = "upper" if upper_is_problem else "lower"\r
    lim = limit_latex(moving, direction)\r
    target = lim.removeprefix(r"\\lim_{").removesuffix("}")\r
    if moving.is_infinite:\r
        reason = (\r
            rf"The {side} bound is \${to_latex(moving)}$, so replace it with $t$ and let "\r
            rf"\${target}$."\r
        )\r
    else:\r
        reason = (\r
            rf"$f$ breaks down at $x = {to_latex(moving)}$, the {side} end of this piece, so "\r
            rf"replace that end with $t$ and let \${target}$."\r
        )\r
    fixed_value = endpoint_value(antiderivative, fixed, "+" if upper_is_problem else "-")\r
    limit_value, divergence = limit_of(antiderivative, moving, direction)\r
\r
    at_t = to_latex(antiderivative.subs(X, T))\r
    if upper_is_problem:\r
        inner = sympy.Integral(function, (X, start, T))\r
        bracket = rf"\\left[{to_latex(antiderivative)}\\right]_{{{to_latex(start)}}}^{{t}}"\r
        difference = rf"\\left({at_t} - {subtracted_latex(fixed_value)}\\right)"\r
    else:\r
        inner = sympy.Integral(function, (X, T, end))\r
        bracket = rf"\\left[{to_latex(antiderivative)}\\right]_{{t}}^{{{to_latex(end)}}}"\r
        at_t_subtracted = subtracted_latex(antiderivative.subs(X, T))\r
        difference = rf"\\left({to_latex(fixed_value)} - {at_t_subtracted}\\right)"\r
    math = [\r
        to_latex(sympy.Integral(function, (X, start, end))),\r
        f"{lim} {to_latex(inner)}",\r
        f"{lim} {bracket}",\r
        f"{lim} {difference}",\r
    ]\r
    if limit_value is None:\r
        piece_value = None\r
        math.append(r"\\text{does not exist}")\r
    elif upper_is_problem:\r
        piece_value = sympy.simplify(limit_value - fixed_value)\r
    else:\r
        piece_value = sympy.simplify(fixed_value - limit_value)\r
    if piece_value is not None:\r
        math.append(to_latex(piece_value))\r
    if divergence is None:\r
        verdict = "The limit is finite, so this piece converges."\r
    else:\r
        verdict = rf"As \${target}$, {divergence}, so this piece diverges."\r
    step = make_step("Improper integral", f"{reason} {verdict}", math)\r
    # A diverging piece has no value to add.\r
    return step, (piece_value if divergence is None else None)\r
\r
\r
def evaluate_between(function, antiderivative, low, high, variable=X):\r
    """F(high) − F(low), written out: the equation's parts and the value.\r
\r
    The bounds may contain other variables, as an inner integral's do.\r
    """\r
    at_high = endpoint_value(antiderivative, high, "-", variable)\r
    at_low = endpoint_value(antiderivative, low, "+", variable)\r
    value = sympy.simplify(at_high - at_low)\r
    difference = f"{to_latex(at_high)} - {subtracted_latex(at_low)}"\r
    math = [\r
        to_latex(sympy.Integral(function, (variable, low, high))),\r
        rf"\\left[{to_latex(antiderivative)}\\right]_{{{to_latex(low)}}}^{{{to_latex(high)}}}",\r
        difference,\r
    ]\r
    if to_latex(value) != difference:\r
        math.append(to_latex(value))\r
    return math, value\r
\r
\r
def proper_step(function, antiderivative, low, high):\r
    """F(high) − F(low), for an interval where f is continuous: the step and the value."""\r
    math, value = evaluate_between(function, antiderivative, low, high)\r
    step = make_step(\r
        "Fundamental Theorem of Calculus",\r
        r"Evaluate the antiderivative at the upper bound and subtract its value at the lower "\r
        r"bound: $\\int_a^b f(x)\\,dx = F(b) - F(a)$.",\r
        math,\r
    )\r
    return step, value\r
\r
\r
def mpmath_point(point):\r
    if point == sympy.oo:\r
        return mpmath.inf\r
    if point == -sympy.oo:\r
        return -mpmath.inf\r
    return mpmath.mpf(str(sympy.N(point, CHECK_DIGITS)))\r
\r
\r
def sympy_definite(function, low, high):\r
    """SymPy's own definite integration, as an independent opinion, or None."""\r
    try:\r
        result = sympy.integrate(function, (X, low, high))\r
    except Exception:  # Its algorithms fail in many ways; all mean "no opinion".\r
        return None\r
    return None if result.has(sympy.Integral) else result\r
\r
\r
def check_convergent(function, cuts, value, low, high):\r
    with mpmath.workdps(CHECK_DIGITS):\r
        exact = real_value(lambda: sympy.N(value, CHECK_DIGITS))\r
        try:\r
            numeric = mpmath.quad(numeric_function(function), [mpmath_point(cut) for cut in cuts])\r
        except Exception:  # Numerical integration fails in many ways; all mean "unchecked".\r
            numeric = None\r
        if exact is not None and numeric is not None and not isinstance(numeric, mpmath.mpc):\r
            shown = mpmath.nstr(numeric, 10).removesuffix(".0")\r
            if abs(numeric - exact) <= CHECK_TOLERANCE * max(1, abs(exact)):\r
                return {\r
                    "status": "verified",\r
                    "detail": f"A high-precision numerical integration gives \${shown}$, "\r
                    "matching the exact answer.",\r
                }\r
            if low.is_finite and high.is_finite:\r
                return {\r
                    "status": "failed",\r
                    "detail": f"A numerical integration gives \${shown}$, which doesn't match. "\r
                    "Treat this answer with caution.",\r
                }\r
    # Numerical integration over an infinite interval can struggle (slow, oscillating\r
    # integrands), so ask SymPy's own definite integration instead.\r
    other = sympy_definite(function, low, high)\r
    if other is not None and other.is_finite and sympy.simplify(other - value) == 0:\r
        return {\r
            "status": "verified",\r
            "detail": "SymPy's own definite integration, a different method, gives the same value.",\r
        }\r
    return {"status": "unchecked", "detail": "The value couldn't be confirmed by a second method."}\r
\r
\r
def check_divergent(function, low, high):\r
    other = sympy_definite(function, low, high)\r
    if other is not None and (other.is_infinite or other.has(sympy.nan, sympy.zoo, AccumBounds)):\r
        return {\r
            "status": "verified",\r
            "detail": "SymPy's own definite integration, a different method, also finds no "\r
            "finite value.",\r
        }\r
    if other is not None and other.is_finite:\r
        return {\r
            "status": "failed",\r
            "detail": f"SymPy's own definite integration gives \${to_latex(other)}$, which "\r
            "disagrees. Treat this answer with caution.",\r
        }\r
    return {\r
        "status": "unchecked",\r
        "detail": "A divergent integral has no value to check numerically; the limits in the "\r
        "steps show why it diverges.",\r
    }\r
\r
\r
def graph_samples(function, low, high):\r
    """f around the interval, with the part of it that fits on the graph for shading."""\r
    if low.is_finite and high.is_finite:\r
        margin = max(0.25 * float(high - low), 0.5)\r
        start, end = float(low) - margin, float(high) + margin\r
    elif low.is_finite:\r
        start, end = float(low) - 0.5, float(low) + GRAPH_REACH\r
    elif high.is_finite:\r
        start, end = float(high) - GRAPH_REACH, float(high) + 0.5\r
    else:\r
        start, end = -GRAPH_REACH, GRAPH_REACH\r
    shade_from = float(low) if low.is_finite else start\r
    shade_to = float(high) if high.is_finite else end\r
    step = (end - start) / (GRAPH_POINT_COUNT - 1)\r
    points = [start + step * index for index in range(GRAPH_POINT_COUNT)]\r
    # Include the shading's ends, so it starts and stops exactly there.\r
    xs = sorted({round(point, 6) for point in [*points, shade_from, shade_to]})\r
    as_numeric = numeric_function(function)\r
    values = [plot_value(lambda point=point: as_numeric(mpmath.mpf(point))) for point in xs]\r
    return {"x": xs, "input": values, "area": [round(shade_from, 6), round(shade_to, 6)]}\r
\r
\r
def graph_note(low, high, converges):\r
    note = (\r
        f"Shaded: the region between f(x) and the x-axis from {bound_text(low)} to "\r
        f"{bound_text(high)}"\r
    )\r
    if low.is_infinite or high.is_infinite:\r
        note += ", which goes on past the edge of the graph"\r
    note += ". The integral adds the area above the axis and subtracts the area below it."\r
    if not converges:\r
        note += " Here that total has no finite value, so the integral diverges."\r
    return note\r
\r
\r
def definite_integral(function, lower_text, upper_text):\r
    lower = parse_bound(lower_text, "lower")\r
    upper = parse_bound(upper_text, "upper")\r
    constants = constants_in(function, (X,))\r
    if constants:\r
        names = ", ".join(str(constant) for constant in constants)\r
        raise InputError(\r
            f"A definite integral needs a function of x alone, so its answer is a number. "\r
            f"Remove {names}, or use Integrate for an antiderivative with constants."\r
        )\r
    reversed_bounds = (upper - lower).is_negative is True\r
    low, high = (upper, lower) if reversed_bounds else (lower, upper)\r
    integral = to_latex(sympy.Integral(function, (X, lower, upper)))\r
    if low == high:\r
        return result(integral, function, low, high, [], sympy.Integer(0), [low, high], False)\r
\r
    points = problem_points(function, low, high)\r
    try:\r
        antiderivative, _, antiderivative_steps, _ = find_antiderivative(function)\r
    except NoAntiderivative:\r
        return numerical_result(integral, function, low, high, points, reversed_bounds)\r
    steps = []\r
    if reversed_bounds:\r
        steps.append(\r
            make_step(\r
                "Swap the bounds",\r
                r"Integrating from the larger bound to the smaller one gives the negative: "\r
                r"$\\int_a^b f(x)\\,dx = -\\int_b^a f(x)\\,dx$.",\r
                [integral, f"-{to_latex(sympy.Integral(function, (X, low, high)))}"],\r
            )\r
        )\r
    steps.append(\r
        make_step(\r
            "Find an antiderivative",\r
            r"Any antiderivative works, because the constant $C$ cancels in the subtraction, "\r
            r"so take $C = 0$.",\r
            [to_latex(sympy.Integral(function, X)), f"{to_latex(antiderivative)} + C"],\r
            antiderivative_steps,\r
        )\r
    )\r
\r
    report("Evaluating the antiderivative at the bounds…")\r
    pieces = split_into_pieces(low, high, points)\r
    cuts = [low, *[end for _, end in pieces]]\r
    if len(pieces) == 1 and not (low.is_infinite or high.is_infinite or points):\r
        step, value = proper_step(function, antiderivative, low, high)\r
        steps.append(step)\r
        return result(integral, function, low, high, steps, value, cuts, reversed_bounds)\r
\r
    if len(pieces) > 1:\r
        where = ", ".join(f"$x = {to_latex(point)}$" for point in cuts[1:-1])\r
        steps.append(\r
            make_step(\r
                "Split the integral",\r
                "A limit can handle a problem (an infinite bound, or a point where $f$ blows up) "\r
                f"only at one end of an interval, so split the integral at {where}, giving pieces "\r
                "with at most one problem end each. It converges only if every piece converges.",\r
                [\r
                    to_latex(sympy.Integral(function, (X, low, high))),\r
                    " + ".join(to_latex(sympy.Integral(function, (X, a, b))) for a, b in pieces),\r
                ],\r
            )\r
        )\r
    values = []\r
    for start, end in pieces:\r
        if (end.is_infinite or end in points) or (start.is_infinite or start in points):\r
            step, value = improper_piece(function, antiderivative, start, end, points)\r
        else:\r
            step, value = proper_step(function, antiderivative, start, end)\r
        steps.append(step)\r
        values.append(value)\r
    total = None if any(value is None for value in values) else sympy.simplify(sum(values))\r
    return result(integral, function, low, high, steps, total, cuts, reversed_bounds)\r
\r
\r
def numerical_result(integral, function, low, high, points, reversed_bounds):\r
    """The response when f has no antiderivative made of standard functions:\r
    the value computed numerically, split where f blows up."""\r
    report("No formula was found, so integrating numerically…")\r
    cuts = [low, *sorted(points, key=lambda point: float(point)), high]\r
    value = one_variable_value(function, X, cuts)\r
    if reversed_bounds:\r
        value = -value\r
    return {\r
        "ok": True,\r
        "operation": "definite",\r
        "equationLatex": rf"{integral} \\approx {shown(value)}",\r
        "converges": True,\r
        "check": numerical_answer_check(value, "Gauss–Legendre quadrature, a second method,"),\r
        "steps": [no_formula_step(function, X)],\r
        "stepsNote": None,\r
        "graph": graph_samples(function, low, high),\r
        "graphNote": graph_note(low, high, True),\r
    }\r
\r
\r
def result(integral, function, low, high, steps, value, cuts, reversed_bounds):\r
    """The response: value is None when the integral diverges."""\r
    converges = value is not None\r
    if converges:\r
        shown = -value if reversed_bounds else value\r
        equation = f"{integral} = {to_latex(shown)}"\r
        if not shown.is_Rational:\r
            equation += rf" \\approx {mpmath.nstr(mpmath.mpf(str(sympy.N(shown, 15))), 6)}"\r
        check = check_convergent(function, cuts, value, low, high)\r
    else:\r
        equation = rf"{integral} \\text{{ diverges}}"\r
        check = check_divergent(function, low, high)\r
    return {\r
        "ok": True,\r
        "operation": "definite",\r
        "equationLatex": equation,\r
        "converges": converges,\r
        "check": check,\r
        "steps": steps,\r
        "stepsNote": None,\r
        "graph": graph_samples(function, low, high),\r
        "graphNote": graph_note(low, high, converges),\r
    }\r
`,"./python/mathlab/derivative_steps.py":`"""Step-by-step derivatives, using the rules taught in Calculus I.\r
\r
explain_derivative() returns a derivative together with the step that\r
explains it. Each rule computes its result from its own formula (for example\r
u'v + uv' for a product), so the steps and the answer always match. The\r
calculus module double-checks the result against SymPy's diff().\r
\r
The same rules give partial derivatives: differentiating x^2 y with respect\r
to x treats y as a constant, exactly as a student does by hand.\r
"""\r
\r
from dataclasses import dataclass\r
\r
import sympy\r
\r
from mathlab.checks import agree_numerically, test_values\r
from mathlab.expressions import X, factor_latex, power_base_latex, to_latex\r
from mathlab.steps import make_step\r
\r
# The inner variable of the chain rule. It is real so that the derivative of\r
# |u| is sign(u) rather than a formula for complex numbers.\r
U = sympy.Dummy("u", real=True)\r
\r
FUNCTION_NAMES = {\r
    sympy.sin: "sine",\r
    sympy.cos: "cosine",\r
    sympy.tan: "tangent",\r
    sympy.sec: "secant",\r
    sympy.csc: "cosecant",\r
    sympy.cot: "cotangent",\r
    sympy.exp: "eˣ",\r
    sympy.log: "ln",\r
    sympy.asin: "arcsine",\r
    sympy.acos: "arccosine",\r
    sympy.atan: "arctangent",\r
    sympy.sinh: "sinh",\r
    sympy.cosh: "cosh",\r
    sympy.tanh: "tanh",\r
    sympy.Abs: "absolute value",\r
}\r
\r
CHAIN_RULE_ADVICE = (\r
    "Differentiate the outside, keep the inside as it is, then multiply by the derivative of the inside."\r
)\r
\r
\r
@dataclass(frozen=True)\r
class Differentiation:\r
    """What to differentiate with respect to, and whether it is a partial derivative."""\r
\r
    variable: sympy.Symbol = X\r
    partial: bool = False\r
\r
    @property\r
    def name(self):\r
        return to_latex(self.variable)\r
\r
    def of(self, expression):\r
        """LaTeX for the derivative operator applied to expression, like d/dx[...]."""\r
        if self.partial:\r
            operator = rf"\\frac{{\\partial}}{{\\partial {self.name}}}"\r
        else:\r
            operator = rf"\\frac{{d}}{{d{self.name}}}"\r
        return rf"{operator}\\left[{to_latex(expression)}\\right]"\r
\r
\r
ORDINARY = Differentiation()\r
\r
\r
def combine_fractions(expression):\r
    """Combine fractions when that makes the answer shorter.\r
\r
    This turns quotient-rule answers like 1/(x+1) - x/(x+1)^2 into 1/(x+1)^2.\r
    Full simplification is avoided because it rewrites textbook forms, such as\r
    turning 2 sin(x) cos(x) into sin(2x).\r
    """\r
    combined = sympy.together(expression)\r
    # together() also factors sums with no fractions, like x^2 + 2x(x+1), so\r
    # only use it when there is a denominator to combine.\r
    has_denominator = sympy.denom(combined) != 1\r
    if has_denominator and sympy.count_ops(combined) < sympy.count_ops(expression):\r
        return combined\r
    return expression\r
\r
\r
def derivative_with_steps(function, d=ORDINARY, variables=(X,)):\r
    """Return (derivative, steps, steps_note) for the derivative described by d.\r
\r
    If the step-by-step rules fail or disagree with SymPy's diff(), SymPy's\r
    answer is used without steps, and steps_note says so.\r
    """\r
    sympy_derivative = sympy.diff(function, d.variable)\r
    values = test_values(sorted(function.free_symbols - set(variables), key=str))\r
    try:\r
        derivative, step = explain_derivative(function, d)\r
        explained = agree_numerically(derivative.subs(values), sympy_derivative.subs(values), variables)\r
    except Exception:  # Steps are extra: a failure in them must not block the answer.\r
        explained = False\r
    if explained:\r
        steps, steps_note = [step], None\r
    else:\r
        derivative = sympy_derivative\r
        steps, steps_note = [], "Steps aren't available for this derivative."\r
    combined = combine_fractions(derivative)\r
    if combined != derivative and steps:\r
        steps.append(\r
            make_step(\r
                "Simplify",\r
                "Combine the fractions into a single fraction.",\r
                [to_latex(derivative), to_latex(combined)],\r
            )\r
        )\r
    return combined, steps, steps_note\r
\r
\r
def explain_derivative(function, d=ORDINARY):\r
    """Return (derivative, step) for the derivative of function described by d."""\r
    if not function.has(d.variable):\r
        return constant_rule(function, d)\r
    if function == d.variable:\r
        return sympy.Integer(1), make_step(\r
            f"Derivative of {d.name}",\r
            rf"The rate of change of \${d.name}$ with respect to itself is $1$.",\r
            [d.of(function), "1"],\r
        )\r
    if isinstance(function, sympy.Add):\r
        return sum_rule(function, d)\r
    if isinstance(function, sympy.Mul):\r
        return product_or_quotient_rule(function, d)\r
    if isinstance(function, sympy.Pow):\r
        return power_rule(function, d)\r
    if isinstance(function, sympy.Function) and len(function.args) == 1:\r
        return function_rule(function, d)\r
    derivative = sympy.diff(function, d.variable)\r
    return derivative, make_step(\r
        "Derivative",\r
        "SymPy computed this derivative directly; none of the basic rules applies.",\r
        [d.of(function), to_latex(derivative)],\r
    )\r
\r
\r
def explain_part(expression, d):\r
    """Like explain_derivative, but leaves out steps for linear expressions such as\r
    x + 1 or 3x, whose derivatives are obvious."""\r
    derivative, step = explain_derivative(expression, d)\r
    is_linear = expression.is_polynomial(d.variable) and sympy.degree(expression, d.variable) <= 1\r
    return derivative, None if is_linear else step\r
\r
\r
def constant_rule(function, d):\r
    if d.partial and function.free_symbols:\r
        explanation = (\r
            rf"\${to_latex(function)}$ doesn't contain \${d.name}$, so it is treated as a "\r
            "constant, and its derivative is $0$."\r
        )\r
    else:\r
        explanation = "A constant never changes, so its derivative is $0$."\r
    return sympy.Integer(0), make_step("Constant rule", explanation, [d.of(function), "0"])\r
\r
\r
def sum_rule(function, d):\r
    terms = function.as_ordered_terms()\r
    parts = [explain_part(term, d) for term in terms]\r
    derivative = sympy.Add(*(term_derivative for term_derivative, _ in parts))\r
    return derivative, make_step(\r
        "Sum rule",\r
        "Differentiate each term separately, then add the results.",\r
        [d.of(function), " + ".join(d.of(term) for term in terms), to_latex(derivative)],\r
        [step for _, step in parts],\r
    )\r
\r
\r
def product_or_quotient_rule(function, d):\r
    constant, rest = function.as_independent(d.variable, as_Add=False)\r
    if constant != 1:\r
        return constant_multiple_rule(constant, rest, function, d)\r
    factors = function.as_ordered_factors()\r
    denominators = [\r
        factor for factor in factors if isinstance(factor, sympy.Pow) and factor.exp.is_negative\r
    ]\r
    numerators = [factor for factor in factors if factor not in denominators]\r
    if denominators and numerators:\r
        numerator = sympy.Mul(*numerators)\r
        denominator = sympy.Mul(*(1 / factor for factor in denominators))\r
        return quotient_rule(numerator, denominator, function, d)\r
    first, *others = factors\r
    return product_rule(first, sympy.Mul(*others), function, d)\r
\r
\r
def constant_multiple_rule(constant, rest, function, d):\r
    rest_derivative, rest_step = explain_part(rest, d)\r
    derivative = constant * rest_derivative\r
    if d.partial and constant.free_symbols:\r
        explanation = (\r
            rf"\${to_latex(constant)}$ doesn't contain \${d.name}$, so treat it as a constant "\r
            "factor and differentiate the rest."\r
        )\r
    else:\r
        explanation = f"Keep the constant \${to_latex(constant)}$ and differentiate the rest."\r
    return derivative, make_step(\r
        "Constant multiple rule",\r
        explanation,\r
        [d.of(function), rf"{factor_latex(constant)} \\cdot {d.of(rest)}", to_latex(derivative)],\r
        [rest_step],\r
    )\r
\r
\r
def product_rule(first, second, function, d):\r
    first_derivative, first_step = explain_part(first, d)\r
    second_derivative, second_step = explain_part(second, d)\r
    derivative = first_derivative * second + first * second_derivative\r
    return derivative, make_step(\r
        "Product rule",\r
        rf"For a product $uv$, $(uv)' = u'v + uv'$. Here $u = {to_latex(first)}$ "\r
        rf"and $v = {to_latex(second)}$.",\r
        [\r
            d.of(function),\r
            rf"{d.of(first)} \\cdot {factor_latex(second)} + {factor_latex(first)} \\cdot {d.of(second)}",\r
            to_latex(derivative),\r
        ],\r
        [first_step, second_step],\r
    )\r
\r
\r
def quotient_rule(numerator, denominator, function, d):\r
    numerator_derivative, numerator_step = explain_part(numerator, d)\r
    denominator_derivative, denominator_step = explain_part(denominator, d)\r
    derivative = (\r
        numerator_derivative * denominator - numerator * denominator_derivative\r
    ) / denominator**2\r
    formula = (\r
        rf"\\frac{{{d.of(numerator)} \\cdot {factor_latex(denominator)} - "\r
        rf"{factor_latex(numerator)} \\cdot {d.of(denominator)}}}"\r
        rf"{{{power_base_latex(denominator)}^{{2}}}}"\r
    )\r
    return derivative, make_step(\r
        "Quotient rule",\r
        r"For a quotient $\\frac{u}{v}$, $\\left(\\frac{u}{v}\\right)' = \\frac{u'v - uv'}{v^{2}}$. "\r
        rf"Here $u = {to_latex(numerator)}$ and $v = {to_latex(denominator)}$.",\r
        [d.of(function), formula, to_latex(derivative)],\r
        [numerator_step, denominator_step],\r
    )\r
\r
\r
def power_rule(function, d):\r
    base, exponent = function.as_base_exp()\r
    if not exponent.has(d.variable):\r
        return constant_exponent_rule(base, exponent, function, d)\r
    if not base.has(d.variable):\r
        return exponential_rule(base, exponent, function, d)\r
    return logarithmic_differentiation(base, exponent, function, d)\r
\r
\r
def constant_exponent_rule(base, exponent, function, d):\r
    rewrite_note = ""\r
    if not (exponent.is_integer and exponent.is_positive):\r
        power_form = rf"{power_base_latex(base)}^{{{to_latex(exponent)}}}"\r
        rewrite_note = f" Write it as a power first: \${to_latex(function)} = {power_form}$."\r
    if base == d.variable:\r
        derivative = exponent * base ** (exponent - 1)\r
        return derivative, make_step(\r
            "Power rule",\r
            r"Bring the exponent down and lower it by one: "\r
            rf"\${d.of(base ** sympy.Symbol('n'))} = n {d.name}^{{n-1}}$.{rewrite_note}",\r
            [d.of(function), to_latex(derivative)],\r
        )\r
    base_derivative, base_step = explain_part(base, d)\r
    outer_derivative = exponent * base ** (exponent - 1)\r
    derivative = outer_derivative * base_derivative\r
    return derivative, make_step(\r
        "Chain rule",\r
        rf"The outer function is the power $u^{{{to_latex(exponent)}}}$ (use the power rule) "\r
        rf"and the inner function is $u = {to_latex(base)}$. {CHAIN_RULE_ADVICE}{rewrite_note}",\r
        [d.of(function), rf"{factor_latex(outer_derivative)} \\cdot {d.of(base)}", to_latex(derivative)],\r
        [base_step],\r
    )\r
\r
\r
def exponential_rule(base, exponent, function, d):\r
    outer_derivative = function * sympy.log(base)\r
    if exponent == d.variable:\r
        return outer_derivative, make_step(\r
            "Exponential rule",\r
            rf"\${d.of(sympy.Symbol('a') ** d.variable)} = a^{{{d.name}}} \\ln a$ for a constant base $a$.",\r
            [d.of(function), to_latex(outer_derivative)],\r
        )\r
    exponent_derivative, exponent_step = explain_part(exponent, d)\r
    derivative = outer_derivative * exponent_derivative\r
    return derivative, make_step(\r
        "Chain rule",\r
        rf"The outer function is $a^{{u}}$ with $a = {to_latex(base)}$, whose derivative is "\r
        rf"$a^{{u}} \\ln a$, and the inner function is $u = {to_latex(exponent)}$. {CHAIN_RULE_ADVICE}",\r
        [\r
            d.of(function),\r
            rf"{factor_latex(outer_derivative)} \\cdot {d.of(exponent)}",\r
            to_latex(derivative),\r
        ],\r
        [exponent_step],\r
    )\r
\r
\r
def logarithmic_differentiation(base, exponent, function, d):\r
    logarithm = exponent * sympy.log(base)\r
    logarithm_derivative, logarithm_step = explain_derivative(logarithm, d)\r
    derivative = function * logarithm_derivative\r
    return derivative, make_step(\r
        "Logarithmic differentiation",\r
        rf"Both the base and the exponent contain \${d.name}$, so neither the power rule nor the "\r
        rf"exponential rule applies. Rewrite \${to_latex(function)} = e^{{{to_latex(logarithm)}}}$ "\r
        "and use the chain rule.",\r
        [d.of(function), rf"{factor_latex(function)} \\cdot {d.of(logarithm)}", to_latex(derivative)],\r
        [logarithm_step],\r
    )\r
\r
\r
def function_rule(function, d):\r
    outer = function.func\r
    inner = function.args[0]\r
    outer_derivative_formula = sympy.diff(outer(U), U)\r
    if inner == d.variable:\r
        derivative = outer_derivative_formula.subs(U, inner)\r
        name = FUNCTION_NAMES.get(outer)\r
        return derivative, make_step(\r
            f"Derivative of {name}" if name else "Basic derivative",\r
            "One of the basic derivatives to know by heart.",\r
            [d.of(function), to_latex(derivative)],\r
        )\r
    inner_derivative, inner_step = explain_part(inner, d)\r
    outer_derivative = outer_derivative_formula.subs(U, inner)\r
    derivative = outer_derivative * inner_derivative\r
    return derivative, make_step(\r
        "Chain rule",\r
        rf"The outer function is \${to_latex(outer(U))}$, whose derivative is "\r
        rf"\${to_latex(outer_derivative_formula)}$, and the inner function is "\r
        rf"$u = {to_latex(inner)}$. {CHAIN_RULE_ADVICE}",\r
        [d.of(function), rf"{factor_latex(outer_derivative)} \\cdot {d.of(inner)}", to_latex(derivative)],\r
        [inner_step],\r
    )\r
`,"./python/mathlab/directional.py":`"""Directional derivatives and the gradient, for f(x, y) or f(x, y, z).\r
\r
The directional derivative D_u f is the rate of change of f in the direction\r
of a unit vector u: D_u f = ∇f · u. Since ∇f · u = |∇f| cos θ, it is largest,\r
|∇f|, when u points along ∇f, and 0 when u is perpendicular to ∇f.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.checks import numeric_function, plot_value\r
from mathlab.definite import parse_bound\r
from mathlab.derivative_steps import Differentiation, derivative_with_steps\r
from mathlab.expressions import X, Y, Z, InputError, to_latex\r
from mathlab.multivariable import sample_square, sample_surface\r
from mathlab.parsing import constants_in\r
from mathlab.progress import report\r
from mathlab.steps import make_step, separate\r
from mathlab.vectors import vector_latex\r
\r
CHECK_DIGITS = 30\r
CHECK_TOLERANCE = mpmath.mpf("1e-12")\r
# The lesson picture's directions, every this many degrees.\r
ANGLE_STEP = 15\r
SLICE_REACH = 1.5\r
SLICE_POINTS = 41\r
# The lesson picture shows a fixed square this far on each side of the point,\r
# like the partial derivatives picture: an automatic window grows to fit\r
# e^y and hides the slope near the point.\r
PICTURE_HALF_WIDTH = 1.5\r
\r
\r
def latex_value(value):\r
    text = to_latex(value)\r
    if not value.is_Rational and value.is_real:\r
        text += rf" \\approx {mpmath.nstr(mpmath.mpf(str(sympy.N(value, 15))), 6)}"\r
    return text\r
\r
\r
def number(text, name):\r
    """A coordinate typed in a math box: an exact, finite number. A decimal\r
    like 1.1 becomes the fraction 11/10, so answers stay exact."""\r
    value = parse_bound(text, name)\r
    if value.is_infinite:\r
        raise InputError(f"The {name} must be a number.")\r
    return sympy.nsimplify(value, rational=True) if value.has(sympy.Float) else value\r
\r
\r
def parse_problem(function, point_texts, direction):\r
    """The variables, the point, and the direction vector, all exact."""\r
    texts = [text if isinstance(text, str) else "" for text in (point_texts or [])]\r
    texts += [""] * (3 - len(texts))\r
    three = function.has(Z) or texts[2].strip() != ""\r
    variables = (X, Y, Z) if three else (X, Y)\r
    names = ("x", "y", "z")[: len(variables)]\r
    constants = constants_in(function, variables)\r
    if constants:\r
        raise InputError(\r
            f"f must use only {', '.join(names)}, so the answers are numbers. "\r
            f"Remove {', '.join(str(constant) for constant in constants)}."\r
        )\r
    point = tuple(number(texts[index], f"point's {name}") for index, name in enumerate(names))\r
    if not isinstance(direction, dict):\r
        raise InputError("Give the direction as a vector or, for f(x, y), an angle.")\r
    if direction.get("kind") == "angle":\r
        if three:\r
            raise InputError("An angle gives a direction in the plane; for f(x, y, z), give a vector.")\r
        angle = number(direction.get("angle", ""), "angle")\r
        vector = sympy.Matrix([sympy.cos(angle), sympy.sin(angle)])\r
        given = ("angle", angle)\r
    else:\r
        components = list(direction.get("vector") or [])\r
        components += [""] * (len(variables) - len(components))\r
        vector = sympy.Matrix(\r
            [number(text, f"direction's {name} component") for text, name in zip(components, names)]\r
        )\r
        if all(component == 0 for component in vector):\r
            raise InputError("The direction can't be the zero vector: it has no direction.")\r
        given = ("vector", vector)\r
    return variables, point, vector, given\r
\r
\r
def gradient_steps(function, variables, name="f"):\r
    """∇f (or ∇g, for another name): each partial derivative with its steps."""\r
    partials, substeps = [], []\r
    for variable in variables:\r
        d = Differentiation(variable, partial=True)\r
        derivative, steps, _ = derivative_with_steps(function, d, variables)\r
        partials.append(derivative)\r
        substeps.append(\r
            make_step(\r
                f"Partial derivative in {d.name}",\r
                rf"Differentiate with respect to \${d.name}$, treating the other variables as constants.",\r
                [d.of(function), to_latex(derivative)],\r
                steps,\r
            )\r
        )\r
    gradient = sympy.Matrix(partials)\r
    step = make_step(\r
        "Gradient",\r
        r"The gradient collects the partial derivatives into one vector: "\r
        rf"$\\nabla {name} = \\langle {name}_x, {name}_y \\rangle$, or "\r
        rf"$\\langle {name}_x, {name}_y, {name}_z \\rangle$.",\r
        [rf"\\nabla {name} = {vector_latex(gradient)}"],\r
        substeps,\r
    )\r
    return step, gradient\r
\r
\r
def numerical_rate(function, variables, point, unit):\r
    """The rate of change of f along the unit vector, by numerical differentiation."""\r
    as_numeric = numeric_function(function, variables)\r
    with mpmath.workdps(CHECK_DIGITS):\r
        start = [mpmath.mpf(str(sympy.N(value, CHECK_DIGITS))) for value in point]\r
        direction = [mpmath.mpf(str(sympy.N(value, CHECK_DIGITS))) for value in unit]\r
        try:\r
            return mpmath.diff(\r
                lambda s: as_numeric(*(p + s * d for p, d in zip(start, direction))), 0\r
            )\r
        except Exception:  # Numerical differentiation fails in many ways; all mean "no value".\r
            return None\r
\r
\r
def check_against(numeric, exact, what):\r
    if numeric is None or isinstance(numeric, mpmath.mpc):\r
        return {"status": "unchecked", "detail": f"The {what} couldn't be checked numerically."}\r
    with mpmath.workdps(CHECK_DIGITS):\r
        expected = mpmath.mpf(str(sympy.N(exact, CHECK_DIGITS)))\r
        shown = mpmath.nstr(numeric, 10)\r
        if abs(numeric - expected) <= CHECK_TOLERANCE * max(1, abs(expected)):\r
            return {\r
                "status": "verified",\r
                "detail": f"Numerical differentiation gives \${shown}$ for the {what}, matching "\r
                "the exact answer.",\r
            }\r
    return {\r
        "status": "failed",\r
        "detail": f"Numerical differentiation gives \${shown}$ for the {what}, which doesn't "\r
        "match. Treat this answer with caution.",\r
    }\r
\r
\r
def slice_curve(function, point, unit, rate):\r
    """For f(x, y): the slice of the surface through the point in direction u,\r
    and the slice's tangent line, whose slope is D_u f."""\r
    as_numeric = numeric_function(function, (X, Y))\r
    a, b = (float(sympy.N(value)) for value in point)\r
    u = [float(sympy.N(value)) for value in unit]\r
    z0 = float(sympy.N(function.subs({X: point[0], Y: point[1]})))\r
    steps = [SLICE_REACH * (2 * index / (SLICE_POINTS - 1) - 1) for index in range(SLICE_POINTS)]\r
    slope = float(sympy.N(rate))\r
    reach = SLICE_REACH * 0.6\r
    return {\r
        "slice": {\r
            "x": [a + s * u[0] for s in steps],\r
            "y": [b + s * u[1] for s in steps],\r
            "z": [\r
                plot_value(lambda s=s: as_numeric(mpmath.mpf(a + s * u[0]), mpmath.mpf(b + s * u[1])))\r
                for s in steps\r
            ],\r
        },\r
        "tangent": {\r
            "x": [a - reach * u[0], a + reach * u[0]],\r
            "y": [b - reach * u[1], b + reach * u[1]],\r
            "z": [z0 - reach * slope, z0 + reach * slope],\r
        },\r
    }\r
\r
\r
def solve_directional(function, variables, point, vector, given):\r
    """The steps, and the values the answer shows: the gradient (in general and\r
    at the point), the unit vector, D_u f, and the largest rate |∇f|. given is\r
    ("angle", θ) or ("vector", v)."""\r
    substitutions = dict(zip(variables, point))\r
    at = rf"\\left({', '.join(to_latex(value) for value in point)}\\right)"\r
    if not sympy.simplify(function.subs(substitutions)).is_finite:\r
        raise InputError(f"f isn't defined at \${at}$. Choose another point.")\r
    report("Finding the gradient…")\r
    gradient_step, gradient = gradient_steps(function, variables)\r
    gradient_here = gradient.subs(substitutions).applyfunc(sympy.simplify)\r
    if not all(component.is_finite for component in gradient_here):\r
        raise InputError(\r
            f"A partial derivative of f isn't defined at \${at}$, so there is no gradient there."\r
        )\r
    length = sympy.simplify(sympy.sqrt(vector.dot(vector)))\r
    unit = (vector / length).applyfunc(sympy.simplify)\r
    rate = sympy.simplify(gradient_here.dot(unit))\r
    largest = sympy.simplify(sympy.sqrt(gradient_here.dot(gradient_here)))\r
\r
    if given[0] == "angle":\r
        unit_step = make_step(\r
            "Unit vector",\r
            r"A direction at angle $\\theta$ from the positive $x$-axis is the unit vector "\r
            r"$\\mathbf{u} = \\langle \\cos\\theta, \\sin\\theta \\rangle$.",\r
            [\r
                rf"\\mathbf{{u}} = \\langle \\cos {to_latex(given[1])}, \\sin {to_latex(given[1])} \\rangle",\r
                vector_latex(unit),\r
            ],\r
        )\r
    else:\r
        unit_step = make_step(\r
            "Unit vector",\r
            r"A directional derivative needs a unit vector, so divide the direction by its "\r
            r"length: $\\mathbf{u} = \\frac{\\mathbf{v}}{|\\mathbf{v}|}$.",\r
            [\r
                separate(\r
                    rf"|\\mathbf{{v}}| = {to_latex(length)}",\r
                    rf"\\mathbf{{u}} = \\frac{{\\mathbf{{v}}}}{{|\\mathbf{{v}}|}} = {vector_latex(unit)}",\r
                )\r
            ],\r
        )\r
    steps = [\r
        gradient_step,\r
        make_step(\r
            "Gradient at the point",\r
            rf"Put the point \${at}$ into each component of $\\nabla f$.",\r
            [rf"\\nabla f{at} = {vector_latex(gradient_here)}"],\r
        ),\r
        unit_step,\r
        make_step(\r
            "Directional derivative",\r
            r"$D_{\\mathbf{u}} f = \\nabla f \\cdot \\mathbf{u}$: the rate of change of $f$ per unit of "\r
            r"distance moved in the direction $\\mathbf{u}$.",\r
            [\r
                rf"D_{{\\mathbf{{u}}}} f{at} = {vector_latex(gradient_here)} \\cdot {vector_latex(unit)}",\r
                latex_value(rate),\r
            ],\r
        ),\r
    ]\r
    if largest == 0:\r
        steps.append(\r
            make_step(\r
                "Maximum rate of change",\r
                rf"$\\nabla f{at} = \\mathbf{{0}}$, so $f$ has a critical point here: its rate of "\r
                r"change is $0$ in every direction.",\r
                [],\r
            )\r
        )\r
        largest_result = r"0 \\text{ (a critical point: } \\nabla f = \\mathbf{0})"\r
    else:\r
        steps.append(\r
            make_step(\r
                "Maximum rate of change",\r
                r"Since $D_{\\mathbf{u}} f = |\\nabla f| \\cos\\theta$, where $\\theta$ is the angle "\r
                r"between $\\nabla f$ and $\\mathbf{u}$, it is largest, $|\\nabla f|$, when "\r
                r"$\\mathbf{u}$ points along $\\nabla f$ ($\\theta = 0$).",\r
                [rf"|\\nabla f{at}| = {latex_value(largest)}"],\r
            )\r
        )\r
        largest_result = rf"{latex_value(largest)}, \\text{{ along }} {vector_latex(gradient_here)}"\r
    return {\r
        "at": at,\r
        "steps": steps,\r
        "gradient": gradient,\r
        "gradient_here": gradient_here,\r
        "unit": unit,\r
        "rate": rate,\r
        "largest": largest,\r
        "largest_result": largest_result,\r
    }\r
\r
\r
def directional_derivative(function, point_texts, direction):\r
    variables, point, vector, given = parse_problem(function, point_texts, direction)\r
    solved = solve_directional(function, variables, point, vector, given)\r
    at, steps, unit, rate, largest = (solved[key] for key in ("at", "steps", "unit", "rate", "largest"))\r
    gradient, gradient_here = solved["gradient"], solved["gradient_here"]\r
    report("Checking the answer numerically…")\r
    checks = [\r
        {\r
            "label": "Directional derivative",\r
            "check": check_against(numerical_rate(function, variables, point, unit), rate, "directional derivative"),\r
        }\r
    ]\r
    if largest != 0:\r
        steepest = (gradient_here / largest).applyfunc(sympy.simplify)\r
        checks.append(\r
            {\r
                "label": "Maximum rate",\r
                "check": check_against(\r
                    numerical_rate(function, variables, point, steepest), largest, "maximum rate"\r
                ),\r
            }\r
        )\r
    point_names = ", ".join(str(variable) for variable in variables)\r
    return {\r
        "ok": True,\r
        "operation": "directional",\r
        "functionLatex": rf"f({point_names}) = {to_latex(function)}",\r
        "results": [\r
            {"label": "Gradient", "latex": rf"\\nabla f = {vector_latex(gradient)}"},\r
            {"label": "Gradient at the point", "latex": rf"\\nabla f{at} = {vector_latex(gradient_here)}"},\r
            {"label": "Unit vector", "latex": rf"\\mathbf{{u}} = {vector_latex(unit)}"},\r
            {"label": "Directional derivative", "latex": rf"D_{{\\mathbf{{u}}}} f{at} = {latex_value(rate)}"},\r
            {"label": "Maximum rate of change", "latex": solved["largest_result"]},\r
        ],\r
        "checks": checks,\r
        "steps": steps,\r
        # f(x, y, z) has no surface to draw.\r
        "graph": (\r
            {"surface": sample_surface(function, point), **slice_curve(function, point, unit, rate)}\r
            if len(variables) == 2\r
            else None\r
        ),\r
    }\r
\r
\r
def direction_picture(function, point_texts):\r
    """The lesson picture, for f(x, y) at a point: the surface, ∇f there, and for\r
    every ANGLE_STEP degrees the slice in that direction, its tangent line, and\r
    D_u f."""\r
    variables, point, _, _ = parse_problem(function, point_texts, {"kind": "angle", "angle": "0"})\r
    gradient = [sympy.diff(function, variable) for variable in variables]\r
    here = [float(sympy.N(component.subs(dict(zip(variables, point))))) for component in gradient]\r
    directions = []\r
    for degrees in range(0, 360, ANGLE_STEP):\r
        angle = sympy.pi * degrees / 180\r
        unit = sympy.Matrix([sympy.cos(angle), sympy.sin(angle)])\r
        rate = sympy.Matrix(here).dot(unit)\r
        graph = slice_curve(function, point, unit, rate)\r
        directions.append(\r
            {\r
                "degrees": degrees,\r
                "rate": round(float(sympy.N(rate)), 6),\r
                "slice": graph["slice"],\r
                "tangent": graph["tangent"],\r
            }\r
        )\r
    return {\r
        "ok": True,\r
        "operation": "directions",\r
        "point": [float(sympy.N(value)) for value in point],\r
        "value": float(sympy.N(function.subs(dict(zip(variables, point))))),\r
        "gradient": here,\r
        "surface": picture_surface(function, point),\r
        "directions": directions,\r
    }\r
\r
\r
def picture_surface(function, point):\r
    as_numeric = numeric_function(function, (X, Y))\r
    xs, ys, z = sample_square(as_numeric, point, PICTURE_HALF_WIDTH)\r
    value = float(sympy.N(function.subs({X: point[0], Y: point[1]})))\r
    return {"x": xs, "y": ys, "z": z, "point": [float(sympy.N(point[0])), float(sympy.N(point[1])), value]}\r
`,"./python/mathlab/divergence_theorem.py":`"""The divergence theorem: the flux of F out through the boundary of a solid E\r
equals the triple integral of its divergence over E,\r
\r
    ∬_{∂E} F · dS = ∭_E ∇ · F dV,\r
\r
with ∂E oriented outward and F smooth on all of E.\r
\r
E is described the way a triple integral describes it (rectangular,\r
cylindrical, or spherical coordinates). Both sides are computed: the triple\r
integral with the Solver's iterated integrals, and the flux face by face. The\r
faces are where one variable is at one of its bounds; each is parametrized by\r
the other two variables, and its normal is turned to point out of E.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.curl_div import divergence, parse_field\r
from mathlab.curves import latex_value\r
from mathlab.expressions import U, V, X, Y, Z, InputError, to_latex\r
from mathlab.line_integrals import defined_everywhere\r
from mathlab.progress import report\r
from mathlab.steps import make_step\r
from mathlab.surfaces import independent_value, normal_arrows, solve_surface, surface_grid\r
from mathlab.triple import (\r
    COORDINATE_SYSTEMS,\r
    ORDERS,\r
    change_coordinates,\r
    iterated_triple_integral,\r
    numerical_check,\r
    parse_bounds,\r
    spelled,\r
)\r
from mathlab.vectors import vector_latex\r
\r
CHECK_DIGITS = 15\r
CHECK_TOLERANCE = mpmath.mpf("1e-8")\r
# Where a face's normal is compared with the way out of E, as fractions of\r
# its parameter rectangle; the first point where they aren't perpendicular\r
# decides.\r
ORIENTATION_POINTS = ((0.37, 0.41), (0.61, 0.29), (0.23, 0.67), (0.83, 0.71))\r
FACE_GRID = 25\r
# The lesson picture: spheres of these radii around the origin.\r
PICTURE_RADII = [round(0.1 * index, 1) for index in range(1, 16)]\r
PICTURE_GRID = 25\r
\r
\r
def parse_solid(request):\r
    """The variables (innermost first), their bounds, and x, y, z in terms of\r
    them, from a triple integral's description of E."""\r
    coordinates = request.get("coordinates") or "rectangular"\r
    system = COORDINATE_SYSTEMS.get(coordinates)\r
    if system is None:\r
        if coordinates != "rectangular":\r
            raise InputError("Choose rectangular, cylindrical, or spherical coordinates.")\r
        if request.get("order") not in ORDERS:\r
            raise InputError("Choose the order of integration, such as dz dy dx.")\r
        variables = ORDERS[request["order"]]\r
        xyz = sympy.Matrix([X, Y, Z])\r
    else:\r
        variables = system["variables"]\r
        xyz = sympy.Matrix(system["xyz"])\r
    texts = (\r
        (request.get("innerLower"), request.get("innerUpper")),\r
        (request.get("middleLower"), request.get("middleUpper")),\r
        (request.get("lower"), request.get("upper")),\r
    )\r
    bounds = parse_bounds(variables, texts)\r
    return system, variables, bounds, xyz\r
\r
\r
def plain(expression):\r
    """A bound as plain text for a step's name: 2 - z, 1 - x^2, 2π."""\r
    text = sympy.sstr(expression).replace("**", "^").replace("*", "")\r
    for name, letter in (("theta", "θ"), ("phi", "φ"), ("rho", "ρ"), ("pi", "π")):\r
        text = text.replace(name, letter)\r
    return text\r
\r
\r
def free_parameter(variable, low, high, outer):\r
    """One free variable of a face as U: itself when its bounds are numbers, or\r
    low + U (high - low) for 0 ≤ U ≤ 1 when they depend on the outer one."""\r
    if not (low.has(outer) or high.has(outer)):\r
        return U, (low, high)\r
    return low + U * (high - low), (sympy.Integer(0), sympy.Integer(1))\r
\r
\r
def raw_faces(variables, bounds, xyz):\r
    """Each face (index of the fixed variable, which end, its bound, position\r
    r(U, V), U's bounds, V's bounds), before orientation."""\r
    q1, q2, q3 = variables\r
    (low1, high1), (low2, high2), (a, b) = bounds\r
    faces = []\r
    for end, bound in (("low", low1), ("high", high1)):\r
        # q1 at its bound; q2 inside (its bounds may use q3), q3 outside.\r
        inner, inner_bounds = free_parameter(q2, low2.subs(q3, V), high2.subs(q3, V), V)\r
        values = {q1: bound.subs({q2: inner, q3: V}, simultaneous=True), q2: inner, q3: V}\r
        faces.append((0, end, bound, values, inner_bounds, (a, b)))\r
    for end, bound in (("low", low2), ("high", high2)):\r
        # q2 at its bound (a function of q3); q1 inside, q3 outside.\r
        at = bound.subs(q3, V)\r
        inner, inner_bounds = free_parameter(\r
            q1, low1.subs({q2: at, q3: V}, simultaneous=True), high1.subs({q2: at, q3: V}, simultaneous=True), V\r
        )\r
        faces.append((1, end, bound, {q1: inner, q2: at, q3: V}, inner_bounds, (a, b)))\r
    for end, bound in (("low", a), ("high", b)):\r
        # q3 at its bound (a number); q1 inside (its bounds may use q2), q2 outside.\r
        inner, inner_bounds = free_parameter(\r
            q1, low1.subs({q2: V, q3: bound}, simultaneous=True), high1.subs({q2: V, q3: bound}, simultaneous=True), V\r
        )\r
        outer_bounds = (low2.subs(q3, bound), high2.subs(q3, bound))\r
        faces.append((2, end, bound, {q1: inner, q2: V, q3: bound}, inner_bounds, outer_bounds))\r
    return [\r
        (index, end, bound, xyz.subs(values, simultaneous=True).applyfunc(sympy.simplify), values, ub, vb)\r
        for index, end, bound, values, ub, vb in faces\r
    ]\r
\r
\r
def has_area(position, u_bounds, v_bounds):\r
    if any(sympy.simplify(high - low) == 0 for low, high in (u_bounds, v_bounds)):\r
        return False\r
    normal = position.diff(U).cross(position.diff(V)).applyfunc(sympy.simplify)\r
    return normal != sympy.zeros(3, 1)\r
\r
\r
def outward(variables, xyz, index, end, position, values, u_bounds, v_bounds):\r
    """Whether r_U × r_V points out of E: compared with the direction in which\r
    the fixed variable increases, which leaves E at its upper bound and\r
    enters it at its lower one."""\r
    normal = position.diff(U).cross(position.diff(V))\r
    increasing = xyz.diff(variables[index]).subs(values, simultaneous=True)\r
    product = sympy.lambdify((U, V), normal.dot(increasing), modules="mpmath")\r
    (u0, u1), (v0, v1) = ([float(sympy.N(bound)) for bound in side] for side in (u_bounds, v_bounds))\r
    for fu, fv in ORIENTATION_POINTS:\r
        try:\r
            value = float(mpmath.re(product(u0 + fu * (u1 - u0), v0 + fv * (v1 - v0))))\r
        except (ValueError, ZeroDivisionError, TypeError):\r
            continue\r
        if abs(value) > 1e-9:\r
            return (value > 0) == (end == "high")\r
    raise InputError("Couldn't tell which way is out of the solid on one of its faces.")\r
\r
\r
def boundary_faces(variables, bounds, xyz):\r
    """The faces with area, each as (name, position r(u, v), u's bounds, v's\r
    bounds) with r_u × r_v pointing out of E. When the outermost variable goes\r
    all the way around (θ from 0 to 2π), its two faces are the same half-plane\r
    traced in opposite directions, and they cancel."""\r
    faces = raw_faces(variables, bounds, xyz)\r
    start, stop = faces[4], faces[5]\r
    cancel = start[3] == stop[3] and start[5:] == stop[5:]\r
    kept = []\r
    for index, end, bound, position, values, u_bounds, v_bounds in faces:\r
        if index == 2 and cancel:\r
            continue\r
        if not has_area(position, u_bounds, v_bounds):\r
            continue\r
        if not outward(variables, xyz, index, end, position, values, u_bounds, v_bounds):\r
            position = position.subs({U: V, V: U}, simultaneous=True)\r
            u_bounds, v_bounds = v_bounds, u_bounds\r
        kept.append((f"{spelled(variables[index])} = {plain(bound)}", position, u_bounds, v_bounds))\r
    return kept\r
\r
\r
def face_flux(name, position, u_bounds, v_bounds, field):\r
    """One face's flux: its step, the exact value (or None), and the value\r
    computed numerically from the typed field."""\r
    report(f"Finding the flux through the face {name}…")\r
    solved = solve_surface("flux", position, u_bounds, v_bounds, field, general=False)\r
    numeric = independent_value("flux", position, field, u_bounds, v_bounds)\r
    value = solved["value"]\r
    flux = r"\\iint \\mathbf{F} \\cdot d\\mathbf{S}"\r
    math = [flux, latex_value(value)] if value is not None else [rf"{flux} \\approx {shown_number(numeric)}"]\r
    step = make_step(\r
        f"Through the face {name}",\r
        rf"Parametrize the face: $\\mathbf{{r}}(u, v) = {vector_latex(position)}$ with "\r
        rf"\${to_latex(u_bounds[0])} \\le u \\le {to_latex(u_bounds[1])}$ and "\r
        rf"\${to_latex(v_bounds[0])} \\le v \\le {to_latex(v_bounds[1])}$, in the order that makes "\r
        r"$\\mathbf{r}_u \\times \\mathbf{r}_v$ point out of $E$.",\r
        math,\r
        solved["steps"],\r
    )\r
    return step, value, numeric\r
\r
\r
def triple_side(div, system, variables, bounds):\r
    """∭_E ∇ · F dV: the step, the integrand in E's coordinates (None when\r
    ∇ · F = 0), and the exact value."""\r
    if div == 0:\r
        step = make_step(\r
            "Triple integral over E",\r
            r"$\\nabla \\cdot \\mathbf{F} = 0$, so the triple integral is $0$.",\r
            [r"\\iiint_E 0\\, dV", "0"],\r
        )\r
        return step, None, sympy.Integer(0)\r
    substeps = []\r
    integrand = div\r
    if system:\r
        change_step, integrand = change_coordinates(div, system)\r
        substeps.append(change_step)\r
    report("Integrating the divergence over the solid…")\r
    iterated, steps, (_, _, value) = iterated_triple_integral(integrand, variables, bounds)\r
    substeps.extend(steps[1:])\r
    step = make_step(\r
        "Triple integral over E",\r
        r"Integrate $\\nabla \\cdot \\mathbf{F}$ over $E$ as an iterated integral, innermost first.",\r
        [rf"\\iiint_E \\left({to_latex(div)}\\right) dV", iterated, latex_value(value)],\r
        substeps,\r
    )\r
    return step, integrand, value\r
\r
\r
def agrees(first, second):\r
    with mpmath.workdps(CHECK_DIGITS):\r
        expected = mpmath.mpf(str(sympy.N(first, CHECK_DIGITS))) if isinstance(first, sympy.Basic) else first\r
        return abs(second - expected) <= CHECK_TOLERANCE * max(1, abs(expected))\r
\r
\r
def shown_number(value):\r
    return mpmath.nstr(value, 10).removesuffix(".0")\r
\r
\r
def comparison(field, triple_value, flux_numeric):\r
    """The last step, and the check that both sides agree (None when the\r
    theorem doesn't apply because F isn't defined everywhere in E)."""\r
    if flux_numeric is not None and agrees(triple_value, flux_numeric):\r
        step = make_step(\r
            "Compare flux and divergence",\r
            r"The flux out through the boundary equals the triple integral of the divergence, as the "\r
            r"divergence theorem says.",\r
            [r"\\iint_{\\partial E} \\mathbf{F} \\cdot d\\mathbf{S}", r"\\iiint_E \\nabla \\cdot \\mathbf{F}\\, dV", latex_value(triple_value)],\r
        )\r
        check = {\r
            "status": "verified",\r
            "detail": f"The flux, computed numerically face by face from the typed field, is "\r
            f"\${shown_number(flux_numeric)}$, equal to the triple integral, as the divergence theorem says.",\r
        }\r
        return step, check\r
    if not all(defined_everywhere(component) for component in field):\r
        step = make_step(\r
            "Compare flux and divergence",\r
            r"The two sides differ, so the divergence theorem doesn't apply here: it needs $\\mathbf{F}$ with "\r
            r"continuous partial derivatives at every point of $E$, but $\\mathbf{F}$ isn't defined at some "\r
            r"point inside $E$ (where a denominator is $0$, for example). The flux, computed directly, is the "\r
            r"answer.",\r
            [],\r
        )\r
        return step, None\r
    step = make_step(\r
        "Compare flux and divergence",\r
        r"The two sides should be equal by the divergence theorem, but they differ. Treat these answers with "\r
        r"caution.",\r
        [],\r
    )\r
    check = {\r
        "status": "failed",\r
        "detail": "The flux, computed numerically, doesn't match the triple integral. Treat this answer with caution.",\r
    }\r
    return step, check\r
\r
\r
def solid_latex(variables, bounds):\r
    return ", \\\\quad ".join(\r
        rf"{to_latex(low)} \\le {to_latex(variable)} \\le {to_latex(high)}"\r
        for variable, (low, high) in zip(variables, bounds)\r
    )\r
\r
\r
def divergence_theorem(request):\r
    field, field_variables = parse_field(request.get("fieldLatex"))\r
    if len(field_variables) != 3:\r
        raise InputError("The divergence theorem is for fields in space: enter R too.")\r
    system, variables, bounds, xyz = parse_solid(request)\r
    statement = make_step(\r
        "Divergence theorem",\r
        r"$E$ is a solid, $\\partial E$ its boundary surface with the normal pointing out of $E$, and "\r
        r"$\\mathbf{F}$ is smooth on $E$. The flux out through the boundary is the total divergence inside.",\r
        [r"\\iint_{\\partial E} \\mathbf{F} \\cdot d\\mathbf{S}", r"\\iiint_E \\nabla \\cdot \\mathbf{F}\\, dV"],\r
    )\r
    div, div_step = divergence(field, (X, Y, Z))\r
    triple_step, integrand, triple_value = triple_side(div, system, variables, bounds)\r
    faces = boundary_faces(variables, bounds, xyz)\r
    if not faces:\r
        raise InputError("The solid has no volume: check its bounds.")\r
    face_steps, values, numerics = [], [], []\r
    for name, position, u_bounds, v_bounds in faces:\r
        step, value, numeric = face_flux(name, position, u_bounds, v_bounds, field)\r
        face_steps.append(step)\r
        values.append(value)\r
        numerics.append(numeric)\r
    exact_flux = None if any(value is None for value in values) else sympy.simplify(sum(values))\r
    numeric_flux = None if any(numeric is None for numeric in numerics) else sum(numerics)\r
    if exact_flux is not None:\r
        added = " + ".join(rf"\\left({to_latex(value)}\\right)" for value in values)\r
        flux_math = [r"\\iint_{\\partial E} \\mathbf{F} \\cdot d\\mathbf{S}", *([added] if len(values) > 1 else []), latex_value(exact_flux)]\r
    else:\r
        flux_math = [r"\\iint_{\\partial E} \\mathbf{F} \\cdot d\\mathbf{S}", rf"\\approx {mpmath.nstr(numeric_flux, 10)}"]\r
    count = len(faces)\r
    flux_step = make_step(\r
        "Flux through the boundary",\r
        (\r
            rf"The long way, as a check: $\\partial E$ is made of {count} faces with area. "\r
            r"Find the outward flux through each and add."\r
            if count > 1\r
            else r"The long way, as a check: $\\partial E$ is one face with area. Find the outward "\r
            r"flux through it."\r
        ),\r
        flux_math,\r
        face_steps,\r
    )\r
    compare_step, compare_check = comparison(field, triple_value, numeric_flux)\r
    report("Checking the answer numerically…")\r
    checks = []\r
    if integrand is not None:\r
        checks.append({"label": "Triple integral", "check": numerical_check(integrand, variables, bounds, triple_value)})\r
    checks.append({"label": "Flux", "check": flux_check(faces, field, exact_flux, numeric_flux)})\r
    if compare_check is not None:\r
        checks.append({"label": "Divergence theorem", "check": compare_check})\r
    flux_shown = (\r
        f"= {latex_value(exact_flux)}" if exact_flux is not None else rf"\\approx {mpmath.nstr(numeric_flux, 10)}"\r
    )\r
    return {\r
        "ok": True,\r
        "operation": "divergence",\r
        "problemLatex": rf"\\mathbf{{F}} = {vector_latex(field)}, \\quad E: {solid_latex(variables, bounds)}",\r
        "results": [\r
            {"label": "Triple integral", "latex": rf"\\iiint_E \\nabla \\cdot \\mathbf{{F}}\\, dV = {latex_value(triple_value)}"},\r
            {"label": "Flux out of E", "latex": rf"\\iint_{{\\partial E}} \\mathbf{{F}} \\cdot d\\mathbf{{S}} {flux_shown}"},\r
        ],\r
        "checks": checks,\r
        "steps": [statement, div_step, triple_step, flux_step, compare_step],\r
        "graph": {\r
            "faces": [surface_grid(position, ub, vb, FACE_GRID) for _, position, ub, vb in faces],\r
            "normals": [\r
                arrow\r
                for _, position, ub, vb in faces\r
                for arrow in normal_arrows(position.diff(U).cross(position.diff(V)), position, ub, vb)\r
            ],\r
        },\r
    }\r
\r
\r
def flux_check(faces, field, exact, numeric):\r
    if numeric is None:\r
        return {"status": "unchecked", "detail": "The flux couldn't be checked numerically."}\r
    if exact is not None:\r
        if agrees(exact, numeric):\r
            return {\r
                "status": "verified",\r
                "detail": f"Integrating numerically over each face, straight from the typed field, gives "\r
                f"\${shown_number(numeric)}$ in all, matching the exact answer.",\r
            }\r
        return {\r
            "status": "failed",\r
            "detail": f"Integrating numerically over the faces gives \${shown_number(numeric)}$, which doesn't "\r
            "match. Treat this answer with caution.",\r
        }\r
    others = [independent_value("flux", position, field, ub, vb, "tanh-sinh") for _, position, ub, vb in faces]\r
    if all(other is not None for other in others) and agrees(numeric, sum(others)):\r
        return {\r
            "status": "numerical",\r
            "detail": f"Some faces have no exact form, so the flux was computed numerically: two different "\r
            f"methods (Gauss–Legendre and tanh-sinh quadrature) agree on \${shown_number(numeric)}$.",\r
        }\r
    return {\r
        "status": "unchecked",\r
        "detail": "Some faces have no exact form, and two numerical methods didn't agree closely enough.",\r
    }\r
\r
\r
# ------------------------------------------------------------------ the lesson picture\r
\r
\r
def flux_picture(request):\r
    """The lesson picture: spheres of growing radius around the origin, and for\r
    each the flux out of it, the triple integral of the divergence over the\r
    ball inside, and F · n on the sphere, for coloring."""\r
    field, field_variables = parse_field(request.get("fieldLatex"))\r
    if len(field_variables) != 3:\r
        raise InputError("The picture is for fields in space.")\r
    radius = sympy.Symbol("s", positive=True)\r
    rho = sympy.Symbol("rho", positive=True)\r
    phi, theta = sympy.symbols("phi theta", real=True)\r
    unit = sympy.Matrix([sympy.sin(phi) * sympy.cos(theta), sympy.sin(phi) * sympy.sin(theta), sympy.cos(phi)])\r
\r
    def on(point):\r
        return field.subs({X: point[0], Y: point[1], Z: point[2]}, simultaneous=True)\r
\r
    outflow = sympy.simplify(on(radius * unit).dot(unit))\r
    flux = sympy.integrate(outflow * radius**2 * sympy.sin(phi), (phi, 0, sympy.pi), (theta, 0, 2 * sympy.pi))\r
    div = sympy.simplify(divergence(field, (X, Y, Z))[0].subs({X: rho * unit[0], Y: rho * unit[1], Z: rho * unit[2]}))\r
    total = sympy.integrate(\r
        div * rho**2 * sympy.sin(phi), (rho, 0, radius), (phi, 0, sympy.pi), (theta, 0, 2 * sympy.pi)\r
    )\r
    if flux.has(sympy.Integral) or total.has(sympy.Integral):\r
        raise InputError("The picture needs a field whose flux SymPy can integrate exactly.")\r
    color = sympy.lambdify((radius, phi, theta), outflow, modules="math")\r
    phis = [sympy.pi * i / (PICTURE_GRID - 1) for i in range(PICTURE_GRID)]\r
    thetas = [2 * sympy.pi * j / (PICTURE_GRID - 1) for j in range(PICTURE_GRID)]\r
    angles = [[(float(p), float(t)) for p in phis] for t in thetas]\r
    sphere = {\r
        name: [[round(float(function(p, t)), 6) for p, t in row] for row in angles]\r
        for name, function in zip(\r
            ("x", "y", "z"),\r
            (\r
                lambda p, t: mpmath.sin(p) * mpmath.cos(t),\r
                lambda p, t: mpmath.sin(p) * mpmath.sin(t),\r
                lambda p, t: mpmath.cos(p),\r
            ),\r
        )\r
    }\r
    positions = []\r
    for size in PICTURE_RADII:\r
        positions.append(\r
            {\r
                "radius": size,\r
                "flux": round(float(flux.subs(radius, size)), 6),\r
                "volume": round(float(total.subs(radius, size)), 6),\r
                "outflow": [[round(float(color(size, p, t)), 6) for p, t in row] for row in angles],\r
            }\r
        )\r
    return {"ok": True, "operation": "fluxPicture", "sphere": sphere, "positions": positions}\r
`,"./python/mathlab/double.py":`"""Double integrals, as iterated integrals (Fubini's theorem).\r
\r
The inside integral is taken first, with the outside variable held constant;\r
its bounds may depend on the outside variable, which describes a region that\r
isn't a rectangle. The value is checked with a numerical double integration.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.antiderivatives import NoAntiderivative, find_antiderivative\r
from mathlab.checks import numeric_function, plot_value, real_value\r
from mathlab.definite import INFINITY, evaluate_between, parse_bound\r
from mathlab.expressions import X, Y, InputError, to_latex\r
from mathlab.latex_input import latex_to_text\r
from mathlab.numerical import iterated_value, no_formula_step, numerical_answer_check, shown\r
from mathlab.parsing import constants_in, parse_function\r
from mathlab.progress import report\r
from mathlab.region import real_number, simplify_on_region\r
from mathlab.reverse_order import is_elementary, reverse_step, reversed_bounds\r
from mathlab.steps import make_step\r
\r
# The order of integration: (inside variable, outside variable).\r
ORDERS = {"dy dx": (Y, X), "dx dy": (X, Y)}\r
CHECK_DIGITS = 15\r
CHECK_TOLERANCE = mpmath.mpf("1e-9")\r
GRID_SIZE = 41\r
OUTLINE_POINTS = 60\r
\r
\r
def parse_inside_bound(text, name, inside, outside):\r
    """An inside bound: a number or an expression in the outside variable."""\r
    if not isinstance(text, str) or text.strip() == "":\r
        raise InputError(f"Enter the {name} bound of the inside integral.")\r
    if INFINITY.search(text):\r
        raise InputError("Infinite bounds in a double integral aren't supported yet.")\r
    try:\r
        bound = parse_function(latex_to_text(text), (outside,))\r
    except InputError as error:\r
        raise InputError(f"The inside integral's {name} bound: {error}") from error\r
    names = {str(symbol) for symbol in bound.free_symbols}\r
    if str(inside) in names:\r
        raise InputError(\r
            f"The inside integral's bounds can depend on {outside} but not on {inside}, "\r
            f"the variable it integrates."\r
        )\r
    if names - {str(outside)}:\r
        raise InputError(\r
            f"The inside integral's {name} bound can use only numbers and {outside}."\r
        )\r
    return bound\r
\r
\r
def parse_outside_bound(text, name):\r
    bound = parse_bound(text, f"outside integral's {name}")\r
    if bound.is_infinite:\r
        raise InputError("Infinite bounds in a double integral aren't supported yet.")\r
    return bound\r
\r
\r
def antiderivative_step(function, variable, antiderivative, steps):\r
    return make_step(\r
        "Find an antiderivative",\r
        rf"Integrate with respect to \${to_latex(variable)}$. Any antiderivative works, because "\r
        r"the constant cancels in the subtraction.",\r
        [to_latex(sympy.Integral(function, variable)), f"{to_latex(antiderivative)} + C"],\r
        steps,\r
    )\r
\r
\r
def numerical_check(function, inside, outside, inner_bounds, outer_bounds, value):\r
    as_numeric = numeric_function(function, (inside, outside))\r
    lower, upper = (numeric_function(bound, (outside,)) for bound in inner_bounds)\r
    with mpmath.workdps(CHECK_DIGITS):\r
        exact = real_value(lambda: sympy.N(value, CHECK_DIGITS))\r
        try:\r
            # real_number drops rounding-size imaginary parts at a curved edge,\r
            # as from √(1 − x²) evaluated just past x = 1.\r
            numeric = mpmath.quad(\r
                lambda o: mpmath.quad(\r
                    lambda i: real_number(as_numeric(i, o)),\r
                    [real_number(lower(o)), real_number(upper(o))],\r
                ),\r
                [mpmath.mpf(str(sympy.N(bound, CHECK_DIGITS))) for bound in outer_bounds],\r
            )\r
        except Exception:  # Numerical integration fails in many ways; all mean "unchecked".\r
            numeric = None\r
        if exact is None or numeric is None or isinstance(numeric, mpmath.mpc):\r
            return {"status": "unchecked", "detail": "The answer couldn't be checked numerically."}\r
        shown = mpmath.nstr(numeric, 10).removesuffix(".0")\r
        if abs(numeric - exact) <= CHECK_TOLERANCE * max(1, abs(exact)):\r
            return {\r
                "status": "verified",\r
                "detail": f"A numerical double integration gives \${shown}$, matching the exact "\r
                "answer.",\r
            }\r
        return {\r
            "status": "failed",\r
            "detail": f"A numerical double integration gives \${shown}$, which doesn't match. "\r
            "Treat this answer with caution.",\r
        }\r
\r
\r
def graph_samples(function, inside, outside, inner_bounds, outer_bounds):\r
    """The surface over a box around the region, which points are in the region,\r
    and the region's outline, all in (x, y) coordinates."""\r
    lower, upper = (numeric_function(bound, (outside,)) for bound in inner_bounds)\r
    a, b = (float(bound) for bound in outer_bounds)\r
    outside_points = [a + (b - a) * index / (OUTLINE_POINTS - 1) for index in range(OUTLINE_POINTS)]\r
    edges = [\r
        [plot_value(lambda o=o: lower(mpmath.mpf(o))) for o in outside_points],\r
        [plot_value(lambda o=o: upper(mpmath.mpf(o))) for o in outside_points],\r
    ]\r
    if any(value is None for edge in edges for value in edge):\r
        raise InputError(\r
            "The inside integral's bounds aren't defined along the whole outside range."\r
        )\r
    inside_min = min(min(edge) for edge in edges)\r
    inside_max = max(max(edge) for edge in edges)\r
\r
    def padded(low, high):\r
        margin = max(0.1 * (high - low), 0.25)\r
        return low - margin, high + margin\r
\r
    outside_range, inside_range = padded(a, b), padded(inside_min, inside_max)\r
    if outside == X:\r
        x_range, y_range = outside_range, inside_range\r
    else:\r
        x_range, y_range = inside_range, outside_range\r
\r
    def grid(low, high):\r
        step = (high - low) / (GRID_SIZE - 1)\r
        return [round(low + step * index, 6) for index in range(GRID_SIZE)]\r
\r
    xs, ys = grid(*x_range), grid(*y_range)\r
    as_numeric = numeric_function(function, (X, Y))\r
\r
    def in_region(x, y):\r
        o, i = (x, y) if outside == X else (y, x)\r
        if not a - 1e-9 <= o <= b + 1e-9:\r
            return False\r
        low, high = (\r
            plot_value(lambda bound=bound: bound(mpmath.mpf(o))) for bound in (lower, upper)\r
        )\r
        if low is None or high is None:\r
            return False\r
        return min(low, high) - 1e-9 <= i <= max(low, high) + 1e-9\r
\r
    def height(x, y):\r
        return plot_value(lambda: as_numeric(mpmath.mpf(x), mpmath.mpf(y)))\r
\r
    z = [[height(x, y) for x in xs] for y in ys]\r
    region = [[in_region(x, y) for x in xs] for y in ys]\r
    # The outline: along the lower edge, up the far side, back along the upper edge.\r
    path = [\r
        *zip(outside_points, edges[0]),\r
        *zip(reversed(outside_points), reversed(edges[1])),\r
        (outside_points[0], edges[0][0]),\r
    ]\r
    if outside == X:\r
        outline = {"x": [o for o, _ in path], "y": [i for _, i in path]}\r
    else:\r
        outline = {"x": [i for _, i in path], "y": [o for o, _ in path]}\r
    return {"x": xs, "y": ys, "z": z, "region": region, "outline": outline}\r
\r
\r
def double_integral(function, order, inner_texts, outer_texts):\r
    if order not in ORDERS:\r
        raise InputError("Choose the order of integration: dy dx or dx dy.")\r
    inside, outside = ORDERS[order]\r
    constants = constants_in(function, (X, Y))\r
    if constants:\r
        names = ", ".join(str(constant) for constant in constants)\r
        raise InputError(\r
            f"A double integral needs a function of x and y alone, so its answer is a number. "\r
            f"Remove {names}."\r
        )\r
    inner_bounds = tuple(\r
        parse_inside_bound(text, name, inside, outside)\r
        for text, name in zip(inner_texts, ("lower", "upper"))\r
    )\r
    outer_bounds = tuple(\r
        parse_outside_bound(text, name) for text, name in zip(outer_texts, ("lower", "upper"))\r
    )\r
    if (outer_bounds[1] - outer_bounds[0]).is_negative:\r
        raise InputError("The outside integral's lower bound must be at most its upper bound.")\r
\r
    graph = graph_samples(function, inside, outside, inner_bounds, outer_bounds)\r
    iterated = to_latex(sympy.Integral(function, (inside, *inner_bounds), (outside, *outer_bounds)))\r
    failure = steps = value = None\r
    try:\r
        _, steps, value = iterated_integral(function, inside, outside, inner_bounds, outer_bounds)\r
    except NoAntiderivative as error:\r
        failure = error\r
    # A special function in the steps (like the Fresnel integral for ∫ sin(y²) dy)\r
    # isn't how a student would do it, even when the final answer is elementary.\r
    if failure is not None or not is_elementary(value) or uses_special_function(steps):\r
        report("Trying the other order of integration…")\r
        reversed_solution = in_other_order(function, inside, outside, inner_bounds, outer_bounds)\r
        if reversed_solution is not None:\r
            (steps, value), failure = reversed_solution, None\r
    if failure is not None:\r
        report("No formula was found, so integrating numerically…")\r
        value = iterated_value(function, (inside, outside), (inner_bounds, outer_bounds))\r
        return {\r
            "ok": True,\r
            "operation": "double",\r
            "equationLatex": rf"{iterated} \\approx {shown(value)}",\r
            "check": numerical_answer_check(value, "the same method with twice as many points"),\r
            "steps": [no_formula_step(failure.function, failure.variable)],\r
            "stepsNote": None,\r
            "graph": graph,\r
        }\r
    equation = f"{iterated} = {to_latex(value)}"\r
    if not value.is_Rational:\r
        equation += rf" \\approx {mpmath.nstr(mpmath.mpf(str(sympy.N(value, 15))), 6)}"\r
    return {\r
        "ok": True,\r
        "operation": "double",\r
        "equationLatex": equation,\r
        "check": numerical_check(function, inside, outside, inner_bounds, outer_bounds, value),\r
        "steps": steps,\r
        "stepsNote": None,\r
        "graph": graph,\r
    }\r
\r
\r
def uses_special_function(steps):\r
    return any(\r
        step["rule"] == "Special function" or uses_special_function(step["substeps"]) for step in steps\r
    )\r
\r
\r
def in_other_order(function, inside, outside, inner_bounds, outer_bounds):\r
    """(steps, value) with the order reversed, when that region has a simple\r
    description the other way and gives an elementary answer; else None."""\r
    candidate = reversed_bounds(inside, outside, inner_bounds, outer_bounds)\r
    if candidate is None:\r
        return None\r
    new_inner, new_outer = candidate\r
    try:\r
        _, steps, value = iterated_integral(function, outside, inside, new_inner, new_outer)\r
    except NoAntiderivative:\r
        return None\r
    if not is_elementary(value):\r
        return None\r
    first = reverse_step(function, inside, outside, inner_bounds, outer_bounds, candidate)\r
    return [first, *steps], value\r
\r
\r
def iterated_integral(function, inside, outside, inner_bounds, outer_bounds, general=True, written=None):\r
    """The iterated integral's LaTeX, its steps, and its exact value: the inside\r
    integral first, with the outside variable held constant, then the outside.\r
    Practice problems use it too. Without general, only the textbook rules\r
    are tried, and InputError means they found no antiderivative. written is\r
    the double integral's LaTeX when function isn't what it was written with,\r
    as after a change to polar coordinates."""\r
    report("Integrating the inside integral…")\r
    inner_antiderivative, _, inner_steps, _ = find_antiderivative(function, inside, general=general)\r
    inner_math, inner_value = evaluate_between(\r
        function, inner_antiderivative, *inner_bounds, inside\r
    )\r
    # The result is used only inside the region, which can make it simpler.\r
    simpler = simplify_on_region(inner_value, (outside,), (outer_bounds,))\r
    if simpler != inner_value:\r
        inner_math.append(to_latex(simpler))\r
        inner_value = simpler\r
    if inner_value.has(sympy.nan, sympy.zoo, sympy.oo, -sympy.oo):\r
        raise InputError(\r
            "The inside integral has no finite value everywhere on the region, so this double "\r
            "integral is improper, which the Solver can't do yet."\r
        )\r
    report("Integrating the outside integral…")\r
    outer_antiderivative, _, outer_steps, _ = find_antiderivative(inner_value, outside, general=general)\r
    outer_math, value = evaluate_between(inner_value, outer_antiderivative, *outer_bounds, outside)\r
\r
    iterated = to_latex(sympy.Integral(function, (inside, *inner_bounds), (outside, *outer_bounds)))\r
    inside_name, outside_name = to_latex(inside), to_latex(outside)\r
    steps = [\r
        make_step(\r
            "Iterated integral",\r
            rf"Write the double integral over the region $R$ as an iterated integral: integrate "\r
            rf"with respect to \${inside_name}$ first, from \${to_latex(inner_bounds[0])}$ to "\r
            rf"\${to_latex(inner_bounds[1])}$, then with respect to \${outside_name}$ from "\r
            rf"\${to_latex(outer_bounds[0])}$ to \${to_latex(outer_bounds[1])}$.",\r
            [written or rf"\\iint_{{R}} {to_latex(function)}\\, dA", iterated],\r
        ),\r
        make_step(\r
            "Inside integral",\r
            rf"Integrate with respect to \${inside_name}$, treating \${outside_name}$ as a constant, "\r
            r"then subtract the antiderivative's values at the bounds.",\r
            inner_math,\r
            [antiderivative_step(function, inside, inner_antiderivative, inner_steps)],\r
        ),\r
        make_step(\r
            "Outside integral",\r
            rf"Integrate the result with respect to \${outside_name}$ and evaluate between its "\r
            r"bounds.",\r
            outer_math,\r
            [antiderivative_step(inner_value, outside, outer_antiderivative, outer_steps)],\r
        ),\r
    ]\r
    # The double integrals lesson's key formula these steps use, for the\r
    # "Learn it" link: Fubini's theorem on a rectangle, or the region's type\r
    # when the inside bounds are curves.\r
    if {inside, outside} == {X, Y}:\r
        # Practice problems may pass plain numbers as bounds.\r
        curved = any(sympy.sympify(bound).has(outside) for bound in inner_bounds)\r
        if not curved:\r
            formula = "Fubini's theorem (rectangle)"\r
        elif inside == Y:\r
            formula = "Type I region"\r
        else:\r
            formula = "Type II region"\r
        for step in steps:\r
            step["formulas"] = [formula]\r
    return iterated, steps, value\r
`,"./python/mathlab/equation_answers.py":`"""Practice answers that are a whole line or plane instead of one number.\r
\r
A line can be written many ways: any point on it, and any nonzero multiple of\r
its direction. So a typed line is right when its direction is parallel to the\r
expected direction and its point lies on the expected line. A plane's\r
equation can be multiplied by any nonzero number, so a typed plane is right\r
when its normal is parallel to the expected normal and a point of the\r
expected plane satisfies it.\r
"""\r
\r
import re\r
\r
import sympy\r
\r
from mathlab.expressions import T, X, Y, Z, InputError\r
from mathlab.latex_input import latex_to_text\r
from mathlab.parsing import parse_function\r
from mathlab.planes import plane_equation_latex\r
\r
LINE_HELP = "Type the line as (x₀, y₀, z₀) + t(a, b, c), or as x = …, y = …, z = …, using t."\r
PLANE_HELP = "Type the plane's whole equation, such as 2x - y + 3z = 5."\r
VECTOR_HELP = "Type the vector as ⟨a, b, c⟩ or (a, b, c), such as (2/3, -1/3, 2/3)."\r
\r
# \\left and \\right before a bracket only size it.\r
SIZING = re.compile(r"\\\\m?(?:left|right)(?=[()\\[\\]<>.]|\\\\langle|\\\\rangle|\\\\lt|\\\\gt)")\r
# Angle brackets, typed or pasted, read as parentheses.\r
ANGLE_BRACKETS = [(r"\\langle", "("), (r"\\rangle", ")"), (r"\\lt", "("), (r"\\gt", ")"), ("<", "("), (">", ")")]\r
# x = ..., y = ..., z = ...: the separators between the three.\r
SEPARATORS = re.compile(r"(?:\\\\,|\\\\;|\\\\:|\\\\quad|\\\\qquad|\\\\text\\{[^}]*\\}|,|;|\\s)+$")\r
PARAMETRIC = re.compile(r"(?<![A-Za-z\\\\])([xyz])\\s*=")\r
# Spaces, and spacing like \\, in t\\,(3, -1, -2), before a vector.\r
TRAILING_SPACE = re.compile(r"(?:\\\\[,;:! ]|\\\\q?quad|\\s)+$")\r
\r
\r
def latex_number(latex, variables):\r
    return parse_function(latex_to_text(latex), variables)\r
\r
\r
def vector_groups(latex, help_message=LINE_HELP):\r
    """The (start, end, components) of each top-level ( , , ) in latex."""\r
    groups, stack = [], []\r
    for index, character in enumerate(latex):\r
        if character in "([{":\r
            stack.append([character, index, []])\r
        elif character in ")]}":\r
            if not stack:\r
                raise InputError(help_message)\r
            opening, start, commas = stack.pop()\r
            if opening == "(" and character == ")" and commas and not stack:\r
                cuts = [start, *commas, index]\r
                parts = [latex[a + 1 : b] for a, b in zip(cuts, cuts[1:])]\r
                groups.append((start, index + 1, parts))\r
        elif character == "," and stack and stack[-1][0] == "(":\r
            stack[-1][2].append(index)\r
    if stack:\r
        raise InputError(help_message)\r
    return groups\r
\r
\r
def parse_vector_answer(latex):\r
    """A typed vector, like ⟨2/3, -1/3, 2/3⟩ or (1, 0, \\\\sqrt{2}), as a 3 by 1\r
    matrix of numbers. A name in front, like u = ⟨…⟩, is allowed."""\r
    latex = SIZING.sub("", latex.strip())\r
    for written, read in ANGLE_BRACKETS:\r
        latex = latex.replace(written, read)\r
    latex = TRAILING_SPACE.sub("", latex.split("=")[-1].strip()).strip()\r
    groups = vector_groups(latex, VECTOR_HELP)\r
    # Exactly one ( , , ) and nothing else around it.\r
    if len(groups) != 1 or groups[0][0] != 0 or groups[0][1] != len(latex) or len(groups[0][2]) != 3:\r
        raise InputError(VECTOR_HELP)\r
    components = [latex_number(part, ()) for part in groups[0][2]]\r
    if any(component.free_symbols for component in components):\r
        raise InputError("Each component of the vector is a number, like 2, -1/3, or √2.")\r
    return sympy.Matrix(components)\r
\r
\r
def coordinates_from_vectors(latex):\r
    """x(t), y(t), z(t) from a vector form like (2, -1, 0) + t(3, -1, -2): each\r
    vector is replaced by one of its components, and what is left is read."""\r
    groups = vector_groups(latex)\r
    if not groups or any(len(parts) != 3 for _, _, parts in groups):\r
        raise InputError(LINE_HELP)\r
    coordinates = []\r
    for k in range(3):\r
        pieces, last = [], 0\r
        for start, end, parts in groups:\r
            before = TRAILING_SPACE.sub("", latex[last:start])\r
            after = latex[end:].lstrip()\r
            # t(3, -1, -2) and (3, -1, -2)t are products, written out so the\r
            # component isn't read as a function's argument.\r
            times_before = r"\\cdot" if before and (before[-1].isalnum() or before[-1] in ")}") else ""\r
            times_after = r"\\cdot" if after and after[0].isalnum() else ""\r
            pieces += [latex[last:start], rf"{times_before}\\left({parts[k]}\\right){times_after}"]\r
            last = end\r
        pieces.append(latex[last:])\r
        coordinates.append(latex_number("".join(pieces), (T,)))\r
    return coordinates\r
\r
\r
def coordinates_from_equations(latex):\r
    """x(t), y(t), z(t) from x = 2 + 3t, y = -1 - t, z = -2t."""\r
    pieces = PARAMETRIC.split(latex)\r
    found = dict(zip(pieces[1::2], pieces[2::2]))\r
    if pieces[0].strip(" ,;") or sorted(found) != ["x", "y", "z"]:\r
        raise InputError(LINE_HELP)\r
    return [latex_number(SEPARATORS.sub("", found[name]), (T,)) for name in "xyz"]\r
\r
\r
def parse_line_answer(latex):\r
    """A typed line as (point, direction), each a 3 by 1 matrix."""\r
    latex = SIZING.sub("", latex.strip())\r
    for written, read in ANGLE_BRACKETS:\r
        latex = latex.replace(written, read)\r
    if len(PARAMETRIC.findall(latex)) == 3:\r
        coordinates = coordinates_from_equations(latex)\r
    else:\r
        # r(t) = ... : only the right side is the line.\r
        coordinates = coordinates_from_vectors(latex.split("=")[-1])\r
    point, direction = [], []\r
    for coordinate in coordinates:\r
        coordinate = sympy.expand(coordinate)\r
        if coordinate.free_symbols - {T} or sympy.diff(coordinate, T, 2) != 0:\r
            raise InputError("Each coordinate of a line is a number plus a number times t.")\r
        point.append(coordinate.subs(T, 0))\r
        direction.append(sympy.diff(coordinate, T))\r
    point, direction = sympy.Matrix(point), sympy.Matrix(direction)\r
    if direction == sympy.zeros(3, 1):\r
        raise InputError("That is a single point. A line needs t, like (2, -1, 0) + t(3, -1, -2).")\r
    return point, direction\r
\r
\r
def parse_plane_answer(latex):\r
    """A typed plane as (normal, d), for normal · (x, y, z) = d."""\r
    sides = latex.strip().split("=")\r
    if len(sides) != 2 or not all(side.strip() for side in sides):\r
        raise InputError(PLANE_HELP)\r
    left, right = (latex_number(side, (X, Y, Z)) for side in sides)\r
    expression = sympy.expand(left - right)\r
    normal = sympy.Matrix([sympy.diff(expression, variable) for variable in (X, Y, Z)])\r
    if expression.free_symbols - {X, Y, Z} or any(entry.free_symbols for entry in normal):\r
        raise InputError("A plane's equation has only x, y, and z, each times a number.")\r
    if normal == sympy.zeros(3, 1):\r
        raise InputError(PLANE_HELP)\r
    return normal, -expression.subs({X: 0, Y: 0, Z: 0})\r
\r
\r
def parallel(a, b):\r
    return all(sympy.simplify(entry) == 0 for entry in a.cross(b))\r
\r
\r
def same_line(answer, expected):\r
    (point, direction), (expected_point, expected_direction) = answer, expected\r
    return parallel(direction, expected_direction) and parallel(point - expected_point, expected_direction)\r
\r
\r
def point_on_plane(normal, d):\r
    index = next(i for i, entry in enumerate(normal) if entry != 0)\r
    point = sympy.zeros(3, 1)\r
    point[index] = d / normal[index]\r
    return point\r
\r
\r
def same_plane(answer, expected):\r
    (normal, d), (expected_normal, expected_d) = answer, expected\r
    point = point_on_plane(expected_normal, expected_d)\r
    return parallel(normal, expected_normal) and sympy.simplify(normal.dot(point) - d) == 0\r
\r
\r
def plane_latex(normal, d):\r
    return plane_equation_latex(*normal, d)\r
`,"./python/mathlab/exam.py":`"""A mock Calculus III proficiency exam, shaped like UIUC's MATH 241 one: 27\r
questions across the course, the first few basic multiple choice, then\r
multiple choice and short answer that get harder, in 120 minutes.\r
\r
Each question comes from a lesson's practice problems, built from a seed\r
taken from the exam's seed, so every exam is new but the same exam can be\r
rebuilt for checking and grading. Checks only say right or wrong: answers\r
and steps are sent only once the exam is over.\r
"""\r
\r
import functools\r
import random\r
\r
import sympy\r
\r
from mathlab.exam_graphs import GRAPH_QUESTIONS\r
from mathlab.expressions import InputError, X, Y, to_latex\r
from mathlab.practice import (\r
    ANSWER_LABELS,\r
    cached_problem,\r
    expected_latex,\r
    is_correct,\r
    read_answer,\r
)\r
from mathlab.vectors import vector_latex\r
\r
CHOICE, SHORT = "choice", "short"\r
# How many times each kind of question may be checked.\r
CHECKS = {CHOICE: 2, SHORT: 3}\r
CHOICE_COUNT = 4\r
\r
# The 27 questions: the lesson, its practice level (only Lines and planes has\r
# levels), and the format, in course order, basic multiple choice first.\r
BLUEPRINT = [\r
    # Basic multiple choice.\r
    ("vectors", 1, CHOICE),\r
    ("cross-product", 1, CHOICE),\r
    ("lines-and-planes", 1, CHOICE),\r
    ("partial-derivatives", 1, CHOICE),\r
    ("space-curves", 1, CHOICE),\r
    ("directional-derivatives", 1, CHOICE),\r
    # Through the course, multiple choice and short answer.\r
    ("tangent-planes", 1, SHORT),\r
    ("lines-and-planes", 2, SHORT),\r
    ("optimization", 1, CHOICE),\r
    ("double-integrals", 1, SHORT),\r
    ("polar-double-integrals", 1, CHOICE),\r
    ("triple-integrals", 1, SHORT),\r
    ("cylindrical-spherical", 1, CHOICE),\r
    ("change-of-variables", 1, SHORT),\r
    ("line-integrals", 1, CHOICE),\r
    ("greens-theorem", 1, SHORT),\r
    ("curl-divergence", 1, CHOICE),\r
    ("surface-integrals", 1, SHORT),\r
    ("stokes-theorem", 1, SHORT),\r
    ("divergence-theorem", 1, CHOICE),\r
    # The hardest: exam-level problems, multi-step or read from a graph.\r
    ("lines-and-planes", 3, SHORT),\r
    ("graph-match", 1, CHOICE),\r
    ("graph-contour-signs", 1, CHOICE),\r
    ("optimization", 1, SHORT),\r
    ("graph-region", 1, SHORT),\r
    ("graph-field", 1, CHOICE),\r
    ("divergence-theorem", 1, SHORT),\r
]\r
QUESTION_COUNT = len(BLUEPRINT)\r
DURATION_MINUTES = 120\r
\r
\r
class Question:\r
    def __init__(self, problem, format, choices=None, correct_choice=None):\r
        self.problem = problem\r
        self.format = format\r
        self.choices = choices\r
        self.correct_choice = correct_choice\r
\r
\r
def question_seed(exam_seed, index):\r
    return random.Random(f"{exam_seed}-{index}").randrange(10**9)\r
\r
\r
def same_answer(problem, first, second):\r
    if problem.kind == "vector":\r
        return all(is_correct(a, b, ()) for a, b in zip(first, second))\r
    return is_correct(first, second, problem.variables)\r
\r
\r
def mistakes(problem):\r
    """Wrong answers a student might give: a flipped sign, twice or half the\r
    answer, one off, a swapped component or variable."""\r
    expected = problem.expected\r
    if problem.kind == "vector":\r
        swapped = sympy.Matrix([expected[1], expected[0], expected[2]])\r
        first_flipped = sympy.Matrix([-expected[0], expected[1], expected[2]])\r
        last_flipped = sympy.Matrix([expected[0], expected[1], -expected[2]])\r
        return [-expected, 2 * expected, swapped, first_flipped, last_flipped]\r
    candidates = [-expected, 2 * expected, expected / 2, expected + 1, expected - 1]\r
    if problem.variables:\r
        candidates.append(expected.subs({X: Y, Y: X}, simultaneous=True))\r
    elif expected != 0:\r
        candidates.append(1 / expected)\r
    return [sympy.simplify(candidate) for candidate in candidates]\r
\r
\r
def choice_latex(problem, answer):\r
    return vector_latex(answer) if problem.kind == "vector" else to_latex(answer)\r
\r
\r
def multiple_choice(rng, problem):\r
    """Four choices, one right, or None when the problem can't fairly be\r
    multiple choice (its answer is a line or plane without choices of its\r
    own, or any multiple of a vector)."""\r
    if problem.choices is not None:\r
        return problem.choices, problem.correct_choice\r
    if problem.kind not in ("value", "vector"):\r
        return None\r
    wrong = []\r
    for candidate in rng.sample(mistakes(problem), k=len(mistakes(problem))):\r
        if same_answer(problem, candidate, problem.expected):\r
            continue\r
        if any(same_answer(problem, candidate, other) for other in wrong):\r
            continue\r
        wrong.append(candidate)\r
        if len(wrong) == CHOICE_COUNT - 1:\r
            break\r
    if len(wrong) < CHOICE_COUNT - 1:\r
        return None\r
    answers = [problem.expected, *wrong]\r
    rng.shuffle(answers)\r
    correct = next(index for index, answer in enumerate(answers) if answer is problem.expected)\r
    return [choice_latex(problem, answer) for answer in answers], correct\r
\r
\r
@functools.lru_cache(maxsize=64)\r
def exam_question(exam_seed, index):\r
    if not 0 <= index < QUESTION_COUNT:\r
        raise InputError("That exam question doesn't exist.")\r
    lesson, level, format = BLUEPRINT[index]\r
    seed = question_seed(exam_seed, index)\r
    if lesson in GRAPH_QUESTIONS:\r
        problem = GRAPH_QUESTIONS[lesson](random.Random(seed))\r
    else:\r
        problem = cached_problem(lesson, seed, level)\r
    if format == CHOICE or problem.choices is not None:\r
        made = multiple_choice(random.Random(seed), problem)\r
        if made is not None:\r
            return Question(problem, CHOICE, *made)\r
    return Question(problem, SHORT)\r
\r
\r
def question_from(request):\r
    exam_seed, index = request.get("examSeed"), request.get("index")\r
    if not isinstance(exam_seed, int) or not isinstance(index, int):\r
        raise InputError("That exam question doesn't exist.")\r
    return exam_question(exam_seed, index)\r
\r
\r
def exam_question_request(request):\r
    """One question to show: never its answer."""\r
    question = question_from(request)\r
    return {\r
        "ok": True,\r
        "operation": "examQuestion",\r
        "index": request["index"],\r
        "prompt": question.problem.prompt,\r
        "answerLabel": None if question.format == CHOICE else ANSWER_LABELS.get(question.problem.kind),\r
        "choices": question.choices if question.format == CHOICE else None,\r
        "checks": CHECKS[question.format],\r
        "format": question.format,\r
        # Pictures, for graph questions: one with the prompt, or one per choice.\r
        "figure": question.problem.figure,\r
        "choiceFigures": question.problem.choice_figures if question.format == CHOICE else None,\r
    }\r
\r
\r
def exam_check(request):\r
    """Whether an answer is right, and how it was read: never the right answer."""\r
    question = question_from(request)\r
    if question.format == CHOICE:\r
        choice = request.get("choice")\r
        if not isinstance(choice, int) or not 0 <= choice < len(question.choices):\r
            raise InputError("Pick one of the choices first.")\r
        return {\r
            "ok": True,\r
            "operation": "examCheck",\r
            "correct": choice == question.correct_choice,\r
            "yourAnswerLatex": question.choices[choice],\r
        }\r
    answer = request.get("answer", "")\r
    if not isinstance(answer, str) or not answer.strip():\r
        raise InputError("Type your answer in the box first.")\r
    correct, your_answer = read_answer(question.problem, answer)\r
    return {"ok": True, "operation": "examCheck", "correct": correct, "yourAnswerLatex": your_answer}\r
\r
\r
def exam_solution(request):\r
    """The right answer and its steps, for the results once the exam is over."""\r
    question = question_from(request)\r
    answer = (\r
        question.choices[question.correct_choice]\r
        if question.format == CHOICE\r
        else expected_latex(question.problem)\r
    )\r
    return {"ok": True, "operation": "examSolution", "answerLatex": answer, "steps": question.problem.steps}\r
`,"./python/mathlab/exam_graphs.py":`"""Graph questions for the mock proficiency exam: match a function to its\r
surface or contour map, match a vector field to its arrows, read the signs of\r
the partial derivatives off a contour map, and integrate over a region shown\r
in a picture.\r
\r
Each question is a practice Problem with pictures attached: figure, shown with\r
the prompt, and choice_figures, one per choice. A picture is sent as numbers\r
(a grid of values, arrows, or a region's edges) for the page to draw, so the\r
formulas behind the choices stay here.\r
"""\r
\r
import collections\r
import math\r
\r
import sympy\r
\r
from mathlab.double import iterated_integral\r
from mathlab.expressions import X, Y, to_latex\r
from mathlab.practice import Problem\r
from mathlab.steps import make_step, separate\r
from mathlab.vectors import vector_latex\r
\r
CHOICE_LETTERS = "ABCD"\r
GRAPH_CHOICES = [rf"\\text{{Graph {letter}}}" for letter in CHOICE_LETTERS]\r
\r
# A choice for a matching question: the formula, its look-alike group (so the\r
# wrong choices include the ones easiest to confuse with it), and how to\r
# recognize its picture.\r
Shape = collections.namedtuple("Shape", "formula group description")\r
\r
SURFACES = [\r
    Shape(X**2 + Y**2, "round", "a bowl (a paraboloid), opening upward, steeper farther from the $z$-axis"),\r
    Shape(sympy.sqrt(X**2 + Y**2), "round", "a cone: its height is the distance from the $z$-axis, so its sides are straight, with a point at the origin"),\r
    Shape(4 * sympy.exp(-(X**2 + Y**2) / 2), "round", "a single bump, highest at the origin and flattening out toward $0$ far from it"),\r
    Shape(X**2 - Y**2, "saddle", "a saddle that curves up along the $x$-axis and down along the $y$-axis"),\r
    Shape(X * Y, "saddle", "a saddle turned 45°: it is $0$ along both axes, rises over the first and third quadrants ($xy > 0$), and falls over the second and fourth"),\r
    Shape(X**2, "cylinder", "a parabolic cylinder: the parabola $z = x^2$ slid along the $y$-axis, the same for every $y$"),\r
    Shape(Y**2, "cylinder", "a parabolic cylinder: the parabola $z = y^2$ slid along the $x$-axis, the same for every $x$"),\r
    Shape(sympy.sin(X), "waves", "waves that change only with $x$, so the crests run parallel to the $y$-axis"),\r
    Shape(sympy.sin(Y), "waves", "waves that change only with $y$, so the crests run parallel to the $x$-axis"),\r
    Shape(6 - X - Y, "flat", "a plane, sloping down as $x$ or $y$ grows"),\r
]\r
\r
ELLIPSE_LEVELS = [1, 2, 4, 6, 8]\r
HYPERBOLA_LEVELS = [-4, -2, -1, 1, 2, 4]\r
LINE_LEVELS = [-6, -4, -2, 0, 2, 4, 6]\r
PARABOLA_LEVELS = [-4, -2, 0, 2, 4]\r
CONTOURS = [\r
    (Shape(X**2 + Y**2, "ellipse", "circles centered at the origin"), ELLIPSE_LEVELS),\r
    (Shape(X**2 + 4 * Y**2, "ellipse", "ellipses twice as wide as they are tall: $x^2 + 4y^2 = c$ crosses the $x$-axis at $\\\\pm\\\\sqrt{c}$ and the $y$-axis at $\\\\pm\\\\sqrt{c}/2$"), ELLIPSE_LEVELS),\r
    (Shape(4 * X**2 + Y**2, "ellipse", "ellipses twice as tall as they are wide: $4x^2 + y^2 = c$ crosses the $x$-axis at $\\\\pm\\\\sqrt{c}/2$ and the $y$-axis at $\\\\pm\\\\sqrt{c}$"), ELLIPSE_LEVELS),\r
    (Shape(X**2 - Y**2, "hyperbola", "hyperbolas: for $c > 0$ they open left and right, for $c < 0$ up and down"), HYPERBOLA_LEVELS),\r
    (Shape(X * Y, "hyperbola", "hyperbolas in the quadrants: $xy = c$ is in the first and third quadrants for $c > 0$, the second and fourth for $c < 0$"), HYPERBOLA_LEVELS),\r
    (Shape(X + 2 * Y, "line", "parallel lines $y = (c - x)/2$, with slope $-1/2$"), LINE_LEVELS),\r
    (Shape(2 * X + Y, "line", "parallel lines $y = c - 2x$, with slope $-2$"), LINE_LEVELS),\r
    (Shape(Y - X**2, "parabola", "parabolas $y = x^2 + c$, opening up"), PARABOLA_LEVELS),\r
    (Shape(X - Y**2, "parabola", "parabolas $x = y^2 + c$, opening to the right"), PARABOLA_LEVELS),\r
]\r
\r
FIELDS = [\r
    Shape((X, Y), "radial", "points straight away from the origin, longer farther out"),\r
    Shape((-X, -Y), "radial", "points straight toward the origin, longer farther out"),\r
    Shape((-Y, X), "rotation", "circles the origin counterclockwise, longer farther out"),\r
    Shape((Y, -X), "rotation", "circles the origin clockwise, longer farther out"),\r
    Shape((Y, X), "hyperbolic", "flows in along the line $y = -x$ and out along the line $y = x$"),\r
    Shape((X, -Y), "hyperbolic", "flows in along the $y$-axis and out along the $x$-axis"),\r
    Shape((Y, sympy.Integer(0)), "shear", "is horizontal everywhere: right above the $x$-axis, left below it, and $0$ on it"),\r
    Shape((sympy.Integer(0), X), "shear", "is vertical everywhere: up to the right of the $y$-axis, down to the left of it, and $0$ on it"),\r
]\r
\r
# Points where a field question's steps look at the arrows.\r
FIELD_CHECK_POINTS = [(1, 0), (0, 1), (1, 1)]\r
\r
\r
def grid(low, high, count):\r
    step = (high - low) / (count - 1)\r
    return [round(low + index * step, 6) for index in range(count)]\r
\r
\r
def rounded(value):\r
    """Four significant digits: enough to draw, and keeps the saved exam small."""\r
    return float(f"{value:.4g}")\r
\r
\r
def sample(formula, xs, ys):\r
    """f at every grid point, rows[j][i] = f(xs[i], ys[j]), None where undefined."""\r
    evaluate = sympy.lambdify((X, Y), formula, "math")\r
    rows = []\r
    for y in ys:\r
        row = []\r
        for x in xs:\r
            try:\r
                value = float(evaluate(x, y))\r
            except (ValueError, ZeroDivisionError, OverflowError, TypeError):\r
                value = None\r
            row.append(rounded(value) if value is not None and math.isfinite(value) else None)\r
        rows.append(row)\r
    return rows\r
\r
\r
def surface_figure(formula):\r
    xs = ys = grid(-3, 3, 25)\r
    return {"kind": "surface", "x": xs, "y": ys, "z": sample(formula, xs, ys)}\r
\r
\r
def contour_figure(formula, levels, point=None):\r
    # A step of 1/8, so whole-number points like P are on the grid.\r
    xs = ys = grid(-3, 3, 49)\r
    return {\r
        "kind": "contour",\r
        "x": xs,\r
        "y": ys,\r
        "f": sample(formula, xs, ys),\r
        "levels": [rounded(level) for level in levels],\r
        "point": point,\r
    }\r
\r
\r
def field_figure(components):\r
    arrows = []\r
    for x in range(-2, 3):\r
        for y in range(-2, 3):\r
            u, v = (float(component.subs({X: x, Y: y})) for component in components)\r
            arrows.append([x, y, u, v])\r
    return {"kind": "field", "arrows": arrows}\r
\r
\r
def matching_choices(rng, pool, right):\r
    """The right shape and three wrong ones, its look-alikes first, shuffled.\r
    Returns the four and where the right one ended up."""\r
    look_alikes = [shape for shape in pool if shape is not right and shape.group == right.group]\r
    others = [shape for shape in pool if shape is not right and shape.group != right.group]\r
    rng.shuffle(look_alikes)\r
    rng.shuffle(others)\r
    picked = [right, *(look_alikes + others)[: len(CHOICE_LETTERS) - 1]]\r
    rng.shuffle(picked)\r
    return picked, picked.index(right)\r
\r
\r
def graph_choice_problem(prompt, steps, figures, correct, figure=None):\r
    """A multiple-choice problem whose choices are pictures, Graph A to D."""\r
    # No expected value: a choice question is checked by which choice is right.\r
    problem = Problem(prompt, None, (), steps)\r
    problem.choices = GRAPH_CHOICES\r
    problem.correct_choice = correct\r
    problem.choice_figures = figures\r
    problem.figure = figure\r
    return problem\r
\r
\r
def answer_step(correct):\r
    return make_step("The answer", f"So the answer is Graph {CHOICE_LETTERS[correct]}.", [])\r
\r
\r
def surface_match_problem(rng):\r
    right = rng.choice(SURFACES)\r
    picked, correct = matching_choices(rng, SURFACES, right)\r
    formula = right.formula\r
    traces = make_step(\r
        "Look at the traces",\r
        "Cut the surface with the planes $y = 0$ and $x = 0$: the curves left show its shape. "\r
        f"Here they show {right.description}.",\r
        [\r
            separate(\r
                rf"y = 0: \\quad z = {to_latex(formula.subs(Y, 0))}",\r
                rf"x = 0: \\quad z = {to_latex(formula.subs(X, 0))}",\r
            )\r
        ],\r
    )\r
    return graph_choice_problem(\r
        rf"Which graph is the surface $z = {to_latex(formula)}$?",\r
        [traces, answer_step(correct)],\r
        [surface_figure(shape.formula) for shape in picked],\r
        correct,\r
    )\r
\r
\r
def contour_match_problem(rng):\r
    shapes = [shape for shape, _ in CONTOURS]\r
    right = rng.choice(shapes)\r
    picked, correct = matching_choices(rng, shapes, right)\r
    levels_of = {id(shape): levels for shape, levels in CONTOURS}\r
    formula = right.formula\r
    curves = make_step(\r
        "Set f equal to a constant",\r
        f"Each level curve is $f(x, y) = c$ for one number $c$. Here they are {right.description}.",\r
        [rf"{to_latex(formula)} = c"],\r
    )\r
    return graph_choice_problem(\r
        rf"Which graph is the contour map of $f(x, y) = {to_latex(formula)}$? Each level curve is labeled with its value.",\r
        [curves, answer_step(correct)],\r
        [contour_figure(shape.formula, levels_of[id(shape)]) for shape in picked],\r
        correct,\r
    )\r
\r
\r
def graph_match_problem(rng):\r
    """Match a function to its graph: a surface or a contour map."""\r
    return (surface_match_problem if rng.random() < 0.5 else contour_match_problem)(rng)\r
\r
\r
def field_match_problem(rng):\r
    right = rng.choice(FIELDS)\r
    picked, correct = matching_choices(rng, FIELDS, right)\r
    field = sympy.Matrix(right.formula)\r
    values = [\r
        rf"\\mathbf{{F}}({x}, {y}) = {vector_latex(field.subs({X: x, Y: y}))}"\r
        for x, y in FIELD_CHECK_POINTS\r
    ]\r
    arrows = make_step(\r
        "Check a few arrows",\r
        "Put a few points into $\\\\mathbf{F}$: each value is the arrow drawn at that point. "\r
        f"Together they show that $\\\\mathbf{{F}}$ {right.description}.",\r
        [separate(*values)],\r
    )\r
    return graph_choice_problem(\r
        rf"Which graph shows the vector field $\\mathbf{{F}}(x, y) = {vector_latex(field)}$?",\r
        [arrows, answer_step(correct)],\r
        [field_figure(shape.formula) for shape in picked],\r
        correct,\r
    )\r
\r
\r
SIGN_CHOICES = [\r
    r"f_x > 0 \\text{ and } f_y > 0",\r
    r"f_x > 0 \\text{ and } f_y < 0",\r
    r"f_x < 0 \\text{ and } f_y > 0",\r
    r"f_x < 0 \\text{ and } f_y < 0",\r
]\r
POINT_COORDINATES = (-2, -1, 1, 2)\r
\r
\r
def level_spacing(low, high):\r
    """A round gap between labeled levels, giving about a dozen curves."""\r
    rough = (high - low) / 12\r
    return next(step for step in (1, 2, 4, 5, 10, 20, 25, 50) if step >= rough)\r
\r
\r
def contour_signs_problem(rng):\r
    a, b = rng.choice([1, 2, 3]), rng.choice([1, 2, 3])\r
    formula = rng.choice([a * X**2 + b * Y**2, a * X**2 - b * Y**2, a * X * Y, Y - a * X**2, X - b * Y**2])\r
    fx, fy = sympy.diff(formula, X), sympy.diff(formula, Y)\r
    points = [\r
        (x, y)\r
        for x in POINT_COORDINATES\r
        for y in POINT_COORDINATES\r
        if fx.subs({X: x, Y: y}) != 0 and fy.subs({X: x, Y: y}) != 0\r
    ]\r
    px, py = rng.choice(points)\r
    at_point = {X: px, Y: py}\r
    fx_value, fy_value = fx.subs(at_point), fy.subs(at_point)\r
    value = formula.subs(at_point)\r
\r
    figure = contour_figure(formula, [], [px, py])\r
    values = [entry for row in figure["f"] for entry in row if entry is not None]\r
    low, high = min(values), max(values)\r
    spacing = level_spacing(low, high)\r
    # The curve through P, and evenly spaced ones on both sides of it.\r
    figure["levels"] = [\r
        int(value + k * spacing) for k in range(-60, 61) if low < value + k * spacing < high\r
    ]\r
\r
    def change(positive):\r
        return ("increase", "positive") if positive else ("decrease", "negative")\r
\r
    x_change, x_sign = change(fx_value > 0)\r
    y_change, y_sign = change(fy_value > 0)\r
    read = make_step(\r
        "Read the map",\r
        rf"Moving right from $P$ (increasing $x$), the level values {x_change}, so $f_x$ is "\r
        rf"{x_sign} at $P$. Moving up (increasing $y$), they {y_change}, so $f_y$ is {y_sign}.",\r
        [],\r
    )\r
    formula_check = make_step(\r
        "Check with the formula",\r
        rf"The map was drawn from $f(x, y) = {to_latex(formula)}$, and its partial derivatives at $P$ agree.",\r
        [\r
            separate(\r
                rf"f_x = {to_latex(fx)}, \\quad f_x({px}, {py}) = {to_latex(fx_value)} {'>' if fx_value > 0 else '<'} 0",\r
                rf"f_y = {to_latex(fy)}, \\quad f_y({px}, {py}) = {to_latex(fy_value)} {'>' if fy_value > 0 else '<'} 0",\r
            )\r
        ],\r
    )\r
    problem = Problem(\r
        rf"The contour map of a function $f$ is shown, each level curve labeled with its value. "\r
        rf"At the point $P = ({px}, {py})$, which is true?",\r
        None,\r
        (),\r
        [read, formula_check],\r
    )\r
    problem.choices = SIGN_CHOICES\r
    problem.correct_choice = (0 if fx_value > 0 else 2) + (0 if fy_value > 0 else 1)\r
    problem.figure = figure\r
    return problem\r
\r
\r
def path(x_of, t_low, t_high, y_of, count=41):\r
    """A boundary piece (x(t), y(t)) as numbers to draw."""\r
    ts = [t_low + (t_high - t_low) * index / (count - 1) for index in range(count)]\r
    return {"x": [rounded(float(x_of(t))) for t in ts], "y": [rounded(float(y_of(t))) for t in ts]}\r
\r
\r
def label(x, y, text, position):\r
    return {"x": x, "y": y, "text": text, "position": position}\r
\r
\r
def written_line(constant, slope):\r
    """Like "4 − 2x", as plain text for a picture's label."""\r
    term = "x" if slope == 1 else f"{slope}x"\r
    return f"{constant} − {term}"\r
\r
\r
def region_problem(rng):\r
    """∬_R f dA over a region given only by its picture, with its edges labeled."""\r
    kind = rng.choice(["parabola-line", "triangle", "cap", "above-diagonal"])\r
    if kind == "parabola-line":\r
        c = rng.choice([1, 2, 3])\r
        pieces = [path(lambda t: t, 0, c, lambda t: t**2), path(lambda t: c - t, 0, c, lambda t: c * (c - t))]\r
        line_text = "y = x" if c == 1 else f"y = {c}x"\r
        labels = [\r
            label(0.7 * c, (0.7 * c) ** 2, "y = x²", "bottom right"),\r
            label(0.4 * c, 0.4 * c * c, line_text, "top left"),\r
            label(c, c * c, f"({c}, {c * c})", "middle right"),\r
        ]\r
        inside, outside, inner, outer = Y, X, (X**2, c * X), (0, c)\r
        reading = (\r
            rf"$R$ lies above $y = x^2$ and below \${line_text}$. They meet where "\r
            rf"$x^2 = {c if c != 1 else ''}x$, at $x = 0$ and $x = {c}$, so $x$ runs from $0$ to \${c}$, "\r
            rf"and for each $x$, $y$ runs from $x^2$ up to \${to_latex(c * X)}$."\r
        )\r
        functions = [sympy.Integer(1), X, Y, X * Y]\r
    elif kind == "triangle":\r
        width, slope = rng.choice([(1, 2), (2, 1), (2, 2), (3, 1), (1, 3)])\r
        height = width * slope\r
        top = height - slope * X\r
        pieces = [\r
            path(lambda t: t, 0, width, lambda t: 0, 2),\r
            path(lambda t: width - t, 0, width, lambda t: slope * t, 2),\r
            path(lambda t: 0, 0, height, lambda t: height - t, 2),\r
        ]\r
        labels = [\r
            label(width / 2, height / 2, f"y = {written_line(height, slope)}", "top right"),\r
            label(width, 0, f"({width}, 0)", "bottom center"),\r
            label(0, height, f"(0, {height})", "middle left"),\r
        ]\r
        inside, outside, inner, outer = Y, X, (0, top), (0, width)\r
        reading = (\r
            rf"$R$ is the triangle under the line $y = {to_latex(top)}$ in the first quadrant. "\r
            rf"$x$ runs from $0$ to \${width}$, and for each $x$, $y$ runs from $0$ up to \${to_latex(top)}$."\r
        )\r
        functions = [sympy.Integer(1), X, Y, X * Y]\r
    elif kind == "cap":\r
        n = rng.choice([1, 2])\r
        pieces = [\r
            path(lambda t: t, -n, n, lambda t: n * n - t * t),\r
            path(lambda t: n - t, 0, 2 * n, lambda t: 0, 2),\r
        ]\r
        labels = [label(0.6 * n, n * n - (0.6 * n) ** 2, f"y = {n * n} − x²", "top right")]\r
        inside, outside, inner, outer = Y, X, (0, n * n - X**2), (-n, n)\r
        reading = (\r
            rf"$R$ lies above the $x$-axis and below $y = {to_latex(n * n - X**2)}$, which meets the "\r
            rf"$x$-axis at $x = \\pm {n}$. So $x$ runs from $-{n}$ to \${n}$, and for each $x$, $y$ runs "\r
            rf"from $0$ up to \${to_latex(n * n - X**2)}$."\r
        )\r
        functions = [sympy.Integer(1), Y, X**2]\r
    else:\r
        c = rng.choice([1, 2, 3])\r
        pieces = [\r
            path(lambda t: t, 0, c, lambda t: t, 2),\r
            path(lambda t: c - t, 0, c, lambda t: c, 2),\r
            path(lambda t: 0, 0, c, lambda t: c - t, 2),\r
        ]\r
        labels = [\r
            label(c / 2, c / 2, "y = x", "bottom right"),\r
            label(c / 2, c, f"y = {c}", "top center"),\r
            label(c, c, f"({c}, {c})", "middle right"),\r
        ]\r
        inside, outside, inner, outer = Y, X, (X, c), (0, c)\r
        reading = (\r
            rf"$R$ is the triangle above the line $y = x$ and below $y = {c}$, right of the $y$-axis. "\r
            rf"$x$ runs from $0$ to \${c}$, and for each $x$, $y$ runs from $x$ up to \${c}$."\r
        )\r
        functions = [sympy.Integer(1), X, Y, X * Y]\r
\r
    function = rng.choice(functions)\r
    inner, outer = (tuple(map(sympy.sympify, bounds)) for bounds in (inner, outer))\r
    _, integral_steps, value = iterated_integral(function, inside, outside, inner, outer)\r
    read = make_step("Read the region", reading, [])\r
    area = r" (the area of $R$)" if function == 1 else ""\r
    problem = Problem(\r
        rf"The shaded region $R$ is shown. Find $\\iint_R {to_latex(function)}\\, dA\${area}.",\r
        value,\r
        (),\r
        [read, *integral_steps],\r
    )\r
    problem.figure = {"kind": "region", "boundary": pieces, "labels": labels}\r
    return problem\r
\r
\r
# The exam's graph questions, by the name its blueprint uses.\r
GRAPH_QUESTIONS = {\r
    "graph-match": graph_match_problem,\r
    "graph-contour-signs": contour_signs_problem,\r
    "graph-region": region_problem,\r
    "graph-field": field_match_problem,\r
}\r
`,"./python/mathlab/expressions.py":`"""Shared symbols, the input error, and printing math as LaTeX."""\r
\r
import sympy\r
from sympy.printing.latex import LatexPrinter\r
\r
X = sympy.Symbol("x", real=True)\r
Y = sympy.Symbol("y", real=True)\r
Z = sympy.Symbol("z", real=True)\r
# The parameters of parametric and polar curves.\r
T = sympy.Symbol("t", real=True)\r
THETA = sympy.Symbol("theta", real=True)\r
# The parameters of parametric surfaces.\r
U = sympy.Symbol("u", real=True)\r
V = sympy.Symbol("v", real=True)\r
# Cylindrical and spherical coordinates. r and ρ are distances, so SymPy may\r
# simplify √(r²) to r.\r
R = sympy.Symbol("r", nonnegative=True)\r
RHO = sympy.Symbol("rho", nonnegative=True)\r
PHI = sympy.Symbol("phi", real=True)\r
\r
\r
class InputError(Exception):\r
    """The user's input cannot be used; the message says why and what to do."""\r
\r
\r
# Functions written the textbook way: sin x, sin(x^2), sin^2 x.\r
TEXTBOOK_FUNCTIONS = {\r
    "sin": r"\\sin",\r
    "cos": r"\\cos",\r
    "tan": r"\\tan",\r
    "cot": r"\\cot",\r
    "sec": r"\\sec",\r
    "csc": r"\\csc",\r
    "sinh": r"\\sinh",\r
    "cosh": r"\\cosh",\r
    "tanh": r"\\tanh",\r
    "asin": r"\\arcsin",\r
    "acos": r"\\arccos",\r
    "atan": r"\\arctan",\r
    "sech": r"\\operatorname{sech}",\r
    "csch": r"\\operatorname{csch}",\r
    "coth": r"\\coth",\r
    "asec": r"\\operatorname{arcsec}",\r
    "acsc": r"\\operatorname{arccsc}",\r
    "acot": r"\\operatorname{arccot}",\r
    "asinh": r"\\operatorname{arsinh}",\r
    "acosh": r"\\operatorname{arcosh}",\r
    "atanh": r"\\operatorname{artanh}",\r
    "erf": r"\\operatorname{erf}",\r
    "sign": r"\\operatorname{sgn}",\r
}\r
\r
# LaTeX that is taller than a line of text, which needs tall parentheses.\r
TALL_LATEX = (r"\\frac", r"\\int", r"\\sum", r"\\sqrt")\r
\r
\r
class TextbookLatexPrinter(LatexPrinter):\r
    """Prints functions as textbooks write them.\r
\r
    SymPy writes sin(x) as \\\\sin{\\\\left(x \\\\right)}, which shows a gap and\r
    oversized parentheses. This prints sin x, sin(x^2), sin^2 x, and ln|x|.\r
    """\r
\r
    def _argument(self, argument):\r
        text = self._print(argument)\r
        is_simple = isinstance(argument, sympy.Symbol) or (\r
            argument.is_Integer and not argument.could_extract_minus_sign()\r
        )\r
        if is_simple:\r
            return f" {text}"\r
        if any(tall in text for tall in TALL_LATEX):\r
            return rf"\\left({text}\\right)"\r
        return f"({text})"\r
\r
    def _call(self, name, argument, exponent):\r
        if exponent is not None:\r
            name = f"{name}^{{{exponent}}}"\r
        return name + self._argument(argument)\r
\r
    def _print_Function(self, expr, exp=None):\r
        name = TEXTBOOK_FUNCTIONS.get(type(expr).__name__)\r
        if name is None or len(expr.args) != 1:\r
            return super()._print_Function(expr, exp)\r
        return self._call(name, expr.args[0], exp)\r
\r
    def _print_log(self, expr, exp=None):\r
        argument = expr.args[0]\r
        if isinstance(argument, sympy.Abs):\r
            name = r"\\ln" if exp is None else rf"\\ln^{{{exp}}}"\r
            return name + self._print(argument)\r
        return self._call(r"\\ln", argument, exp)\r
\r
\r
LATEX_PRINTER = TextbookLatexPrinter({"inv_trig_style": "full"})\r
\r
\r
def to_latex(expression):\r
    return LATEX_PRINTER.doprint(sympy.sympify(expression))\r
\r
\r
def factor_latex(expression):\r
    """LaTeX for an expression used as a factor, in parentheses when needed."""\r
    # SymPy sometimes stores constants as Python ints, which lack SymPy's methods.\r
    expression = sympy.sympify(expression)\r
    text = to_latex(expression)\r
    if isinstance(expression, sympy.Add) or expression.could_extract_minus_sign():\r
        return rf"\\left({text}\\right)"\r
    return text\r
\r
\r
def power_base_latex(expression):\r
    """LaTeX for an expression that will be raised to a power."""\r
    expression = sympy.sympify(expression)\r
    text = to_latex(expression)\r
    if isinstance(expression, (sympy.Symbol, sympy.Number)) and not expression.could_extract_minus_sign():\r
        return text\r
    return rf"\\left({text}\\right)"\r
\r
\r
def differential_latex(expression, variable):\r
    """LaTeX for a differential like 2x dx, with parentheses around sums: (x + 1) dx."""\r
    expression = sympy.sympify(expression)\r
    text = to_latex(expression)\r
    if isinstance(expression, sympy.Add):\r
        text = rf"\\left({text}\\right)"\r
    return rf"{text}\\,d{to_latex(variable)}"\r
\r
\r
def with_absolute_value_logs(expression):\r
    """Write ln(u) as ln|u|, the textbook form that also holds where u < 0."""\r
    return expression.replace(\r
        lambda part: isinstance(part, sympy.log) and not isinstance(part.args[0], sympy.Abs),\r
        lambda part: sympy.log(sympy.Abs(part.args[0])),\r
    )\r
`,"./python/mathlab/green.py":`"""Green's theorem: ∮_C P dx + Q dy = ∬_D (∂Q/∂x − ∂P/∂y) dA, where C is the\r
boundary of D traced counterclockwise (D on the left) and P and Q have\r
continuous partial derivatives on all of D.\r
\r
D is given the way an iterated integral describes it: between two curves\r
(y from g₁(x) to g₂(x), or x from h₁(y) to h₂(y)), or in polar coordinates\r
(r from r₁(θ) to r₂(θ)). Both sides are computed: the double integral with\r
the Solver's iterated integrals, and the line integral piece by piece around\r
the boundary. Then they are compared, which checks each against the other.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.antiderivatives import NoAntiderivative\r
from mathlab.curves import latex_value, numerical_integral\r
from mathlab.definite import parse_bound\r
from mathlab.double import iterated_integral, numerical_check, parse_inside_bound\r
from mathlab.expressions import R, T, THETA, X, Y, Z, InputError, to_latex\r
from mathlab.latex_input import latex_to_text\r
from mathlab.numerical import ITERATED_AGREEMENT, iterated_value, no_formula_step, numerical_answer_check, shown\r
from mathlab.line_integrals import (\r
    GRAPH_POINTS,\r
    along_curve,\r
    curve_samples,\r
    defined_everywhere,\r
    field_arrows,\r
    gentle,\r
    independent_integrand,\r
    integrate_along,\r
    parenthesized,\r
    simpson,\r
)\r
from mathlab.parsing import parse_function\r
from mathlab.polar import change_to_polar\r
from mathlab.progress import report\r
from mathlab.steps import make_step, separate\r
from mathlab.tangent import only_variables\r
from mathlab.triple import parse_dependent_bound\r
\r
CHECK_DIGITS = 30\r
CHECK_TOLERANCE = mpmath.mpf("1e-9")\r
# Where the region's bounds are compared (lower ≤ upper, r ≥ 0), as fractions\r
# of the outside interval.\r
BOUND_CHECKS = 41\r
# The lesson picture: positions of the sweep, and Simpson's rule with this\r
# many pieces for each small step and for each line across the region.\r
SWEEP_STEPS = 48\r
SIMPSON_PIECES = 8\r
CROSS_PIECES = 32\r
CURL_GRID = 13\r
\r
# What each side of the region is called. The region is "inside from low(o)\r
# to high(o), outside from a to b"; its boundary is the low curve, the edge\r
# at o = b, the high curve, and the edge at o = a.\r
NAMES = {\r
    "dy dx": {"low": "bottom", "end": "right side", "high": "top", "start": "left side"},\r
    "dx dy": {"low": "left side", "end": "top", "high": "right side", "start": "bottom"},\r
    "polar": {"low": "inner curve", "end": "edge", "high": "outer curve", "start": "edge"},\r
}\r
\r
\r
def parse_field(texts):\r
    texts = list(texts or [])\r
    texts += [""] * (2 - len(texts))\r
    field = []\r
    for text, name in zip(texts[:2], ("P", "Q")):\r
        if not isinstance(text, str) or text.strip() == "":\r
            raise InputError(f"Enter {name}.")\r
        try:\r
            component = parse_function(latex_to_text(text), (X, Y, Z))\r
        except InputError as error:\r
            raise InputError(f"{name}: {error}") from error\r
        if component.has(Z):\r
            raise InputError("Green's theorem is for fields in the plane, so P and Q can use only x and y.")\r
        only_variables(component, (X, Y), name)\r
        field.append(component)\r
    return sympy.Matrix(field)\r
\r
\r
def region_from(request):\r
    """The region D: its kind, its inside and outside variables and their\r
    bounds, how (inside, outside) gives (x, y), and the area factor in dA."""\r
    kind = request.get("order") if request.get("regionKind") != "polar" else "polar"\r
    if kind not in NAMES:\r
        raise InputError("Choose how to describe the region: dy dx, dx dy, or polar.")\r
    if kind == "polar":\r
        inside, outside = R, THETA\r
        inner = tuple(\r
            parse_dependent_bound(request.get(key), name, "inside", R, (THETA,))\r
            for key, name in (("innerLower", "lower"), ("innerUpper", "upper"))\r
        )\r
        outer = tuple(\r
            parse_bound(request.get(key), f"{name} θ") for key, name in (("lower", "starting"), ("upper", "ending"))\r
        )\r
    else:\r
        inside, outside = (Y, X) if kind == "dy dx" else (X, Y)\r
        inner = tuple(\r
            parse_inside_bound(request.get(key), name, inside, outside)\r
            for key, name in (("innerLower", "lower"), ("innerUpper", "upper"))\r
        )\r
        outer = tuple(\r
            parse_bound(request.get(key), f"outside integral's {name}")\r
            for key, name in (("lower", "lower"), ("upper", "upper"))\r
        )\r
    if any(bound.is_infinite for bound in outer):\r
        raise InputError("The region must be bounded, so its bounds must be finite.")\r
    width = sympy.simplify(outer[1] - outer[0])\r
    if not width.is_positive:\r
        raise InputError("The outside lower bound must be less than the upper bound, so the region isn't flat.")\r
    if kind == "polar" and (width - 2 * sympy.pi).is_positive:\r
        raise InputError("θ can go once around at most: the ending θ is at most 2π more than the starting one.")\r
    return make_region(kind, inner, outer)\r
\r
\r
def make_region(kind, inner, outer):\r
    """kind is "dy dx", "dx dy", or "polar"; inner and outer are the inside and\r
    outside (lower, upper) bounds. Practice problems use it too."""\r
    inside, outside = {"dy dx": (Y, X), "dx dy": (X, Y), "polar": (R, THETA)}[kind]\r
    region = {\r
        "kind": kind,\r
        "inside": inside,\r
        "outside": outside,\r
        "inner": inner,\r
        "outer": outer,\r
        "factor": R if kind == "polar" else sympy.Integer(1),\r
    }\r
    check_bounds(region)\r
    return region\r
\r
\r
def to_xy(region, inside_value, outside_value):\r
    if region["kind"] == "polar":\r
        return sympy.Matrix([inside_value * sympy.cos(outside_value), inside_value * sympy.sin(outside_value)])\r
    if region["kind"] == "dy dx":\r
        return sympy.Matrix([outside_value, inside_value])\r
    return sympy.Matrix([inside_value, outside_value])\r
\r
\r
def check_bounds(region):\r
    """The lower inside bound must be at most the upper one all along the\r
    region, or the boundary isn't traced counterclockwise; r can't be negative."""\r
    outside = region["outside"]\r
    low, high = (sympy.lambdify(outside, bound, modules="mpmath") for bound in region["inner"])\r
    a, b = (mpmath.mpf(str(sympy.N(bound, 20))) for bound in region["outer"])\r
    for index in range(BOUND_CHECKS):\r
        o = a + (b - a) * index / (BOUND_CHECKS - 1)\r
        try:\r
            ends = [mpmath.mpmathify(bound(o)) for bound in (low, high)]\r
        except (ValueError, ZeroDivisionError, TypeError):\r
            ends = None\r
        if ends is None or any(isinstance(end, mpmath.mpc) and abs(end.imag) > 1e-9 for end in ends):\r
            raise InputError("The inside bounds aren't defined along the whole outside range.")\r
        lower, upper = (mpmath.re(end) for end in ends)\r
        if lower > upper + 1e-9:\r
            raise InputError("The inside lower bound must be at most the upper bound everywhere in the region.")\r
        if region["kind"] == "polar" and lower < -1e-9:\r
            raise InputError("r can't be negative: the lower bound for r must be 0 or more.")\r
\r
\r
def boundary_pieces(region):\r
    """The boundary, counterclockwise: pieces (side, position r(t), interval).\r
\r
    In the (outside, inside) plane, the loop low curve → edge at b → high\r
    curve → edge at a is counterclockwise. For dy dx that is (x, y) itself;\r
    for dx dy and polar coordinates the plane is flipped, so the loop runs\r
    backward. Pieces with no length are left out, and so are the two edges of\r
    a polar region that goes all the way around, which trace the same ray in\r
    opposite directions and cancel.\r
    """\r
    outside = region["outside"]\r
    low, high = region["inner"]\r
    a, b = region["outer"]\r
    pieces = [\r
        ("low", to_xy(region, low.subs(outside, T), T), (a, b)),\r
        ("end", to_xy(region, T, b), (low.subs(outside, b), high.subs(outside, b))),\r
        ("high", to_xy(region, high.subs(outside, T), T), (b, a)),\r
        ("start", to_xy(region, T, a), (high.subs(outside, a), low.subs(outside, a))),\r
    ]\r
    edges_cancel = (\r
        (to_xy(region, T, a) - to_xy(region, T, b)).applyfunc(sympy.simplify) == sympy.zeros(2, 1)\r
        and sympy.simplify(low.subs(outside, a) - low.subs(outside, b)) == 0\r
        and sympy.simplify(high.subs(outside, a) - high.subs(outside, b)) == 0\r
    )\r
    kept = []\r
    for side, position, (start, stop) in pieces:\r
        if side in ("start", "end") and edges_cancel:\r
            continue\r
        if sympy.simplify(stop - start) == 0:\r
            continue\r
        if position.diff(T).applyfunc(sympy.simplify) == sympy.zeros(2, 1):\r
            continue\r
        kept.append((side, position.applyfunc(sympy.simplify), (sympy.simplify(start), sympy.simplify(stop))))\r
    if region["kind"] != "dy dx":\r
        kept = [(side, position, (stop, start)) for side, position, (start, stop) in reversed(kept)]\r
    return kept\r
\r
\r
def side_description(region, side):\r
    """Like "the bottom, $y = 0$" or "the edge $\\\\theta = \\\\pi$"."""\r
    name = NAMES[region["kind"]][side]\r
    low, high = region["inner"]\r
    a, b = region["outer"]\r
    inside, outside = to_latex(region["inside"]), to_latex(region["outside"])\r
    if side in ("low", "high"):\r
        bound = low if side == "low" else high\r
        return rf"the {name}, \${inside} = {to_latex(bound)}$"\r
    value = b if side == "end" else a\r
    return rf"the {name} \${outside} = {to_latex(value)}$"\r
\r
\r
def piece_step(number, region, field, side, position, interval):\r
    """∫ over one piece of the boundary: the step, the exact value (or None),\r
    and the numerical value."""\r
    low, high = interval\r
    velocity = position.diff(T)\r
    on_curve = along_curve(field, (X, Y), position).applyfunc(gentle)\r
    integrand = gentle(sympy.expand(on_curve.dot(velocity)))\r
    direction = "increasing" if (high - low).is_positive else "decreasing"\r
    explanation = (\r
        rf"Along {side_description(region, side)}: $x = {to_latex(position[0])}$, "\r
        rf"$y = {to_latex(position[1])}$, with $t$ {direction} from \${to_latex(low)}$ to "\r
        rf"\${to_latex(high)}$, which keeps $D$ on the left. Then $dx = {to_latex(velocity[0])}\\,dt$ and "\r
        rf"$dy = {to_latex(velocity[1])}\\,dt$."\r
    )\r
    name = rf"\\int_{{C_{number}}} P\\,dx + Q\\,dy"\r
    if integrand == 0:\r
        step = make_step(\r
            f"Along the {NAMES[region['kind']][side]}",\r
            explanation + r" Here $P\\,dx + Q\\,dy = 0$ all along the piece.",\r
            [name, "0"],\r
        )\r
        return step, sympy.Integer(0), mpmath.mpf(0)\r
    report(f"Integrating along piece {number} of the boundary…")\r
    substeps, value, numeric = integrate_along(integrand, interval)\r
    shown = latex_value(value) if value is not None else rf"\\approx {mpmath.nstr(numeric, 10)}"\r
    step = make_step(\r
        f"Along the {NAMES[region['kind']][side]}",\r
        explanation,\r
        [name, to_latex(sympy.Integral(integrand, (T, low, high))), shown],\r
        substeps,\r
    )\r
    return step, value, numeric\r
\r
\r
def line_side(region, field, pieces):\r
    """∮_C P dx + Q dy, piece by piece: the step, the exact value (or None),\r
    and the numerical value."""\r
    steps, values, numerics = [], [], []\r
    for number, (side, position, interval) in enumerate(pieces, start=1):\r
        step, value, numeric = piece_step(number, region, field, side, position, interval)\r
        steps.append(step)\r
        values.append(value)\r
        numerics.append(numeric)\r
    exact = None if any(value is None for value in values) else sympy.simplify(sum(values))\r
    numeric = sum(numerics)\r
    names = " + ".join(rf"\\int_{{C_{number}}}" for number in range(1, len(pieces) + 1))\r
    if exact is not None:\r
        added = " + ".join(parenthesized(value) for value in values)\r
        math = [r"\\oint_C P\\,dx + Q\\,dy", added, latex_value(exact)] if len(values) > 1 else [\r
            r"\\oint_C P\\,dx + Q\\,dy",\r
            latex_value(exact),\r
        ]\r
    else:\r
        math = [r"\\oint_C P\\,dx + Q\\,dy", rf"\\approx {mpmath.nstr(numeric, 10)}"]\r
    count = len(pieces)\r
    step = make_step(\r
        "Line integral around C",\r
        (\r
            rf"The long way, as a check: $C$ is made of {count} pieces, "\r
            rf"\${names}$, each traced so that $D$ is on the left. Integrate along each piece and add."\r
            if count > 1\r
            else r"The long way, as a check: $C$ is one piece, traced so that $D$ is on the left. "\r
            r"Integrate along it."\r
        ),\r
        math,\r
        steps,\r
    )\r
    return step, exact, numeric\r
\r
\r
def curl_step(field):\r
    P, Q = field\r
    Qx, Py = sympy.diff(Q, X), sympy.diff(P, Y)\r
    curl = sympy.simplify(Qx - Py)\r
    step = make_step(\r
        "Green's theorem integrand",\r
        r"$\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y}$ measures how much "\r
        r"$\\mathbf{F}$ circulates, or spins, around each point: positive for counterclockwise. "\r
        r"Green's theorem adds it up over $D$.",\r
        [\r
            separate(\r
                rf"\\frac{{\\partial Q}}{{\\partial x}} = {to_latex(Qx)}",\r
                rf"\\frac{{\\partial P}}{{\\partial y}} = {to_latex(Py)}",\r
                rf"\\frac{{\\partial Q}}{{\\partial x}} - \\frac{{\\partial P}}{{\\partial y}} = {to_latex(curl)}",\r
            ),\r
        ],\r
    )\r
    return step, curl\r
\r
\r
def double_side(region, curl):\r
    """∬_D curl dA as an iterated integral: the step, the integrand in the\r
    region's variables (None when curl is 0), and the exact value."""\r
    if curl == 0:\r
        step = make_step(\r
            "Double integral over D",\r
            r"The integrand is $0$, so the double integral is $0$.",\r
            [r"\\iint_D 0\\, dA", "0"],\r
        )\r
        return step, None, sympy.Integer(0)\r
    inside, outside = region["inside"], region["outside"]\r
    substeps = []\r
    integrand = curl\r
    if region["kind"] == "polar":\r
        integrand, change = change_to_polar(\r
            curl, r"\\left(\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y}\\right)"\r
        )\r
        substeps.append(change)\r
    try:\r
        iterated, steps, value = iterated_integral(integrand, inside, outside, region["inner"], region["outer"])\r
        substeps.extend(steps[1:])\r
    except NoAntiderivative as error:\r
        report("No formula was found, so integrating numerically…")\r
        value = iterated_value(integrand, (inside, outside), (region["inner"], region["outer"]))\r
        iterated = to_latex(sympy.Integral(integrand, (inside, *region["inner"]), (outside, *region["outer"])))\r
        substeps.append(no_formula_step(error.function, error.variable))\r
    step = make_step(\r
        "Double integral over D",\r
        rf"Integrate over $D$ as an iterated integral: \${to_latex(inside)}$ inside, from "\r
        rf"\${to_latex(region['inner'][0])}$ to \${to_latex(region['inner'][1])}$, then "\r
        rf"\${to_latex(outside)}$ from \${to_latex(region['outer'][0])}$ to \${to_latex(region['outer'][1])}$.",\r
        [rf"\\iint_D \\left({to_latex(curl)}\\right) dA", iterated, double_latex(value)],\r
        substeps,\r
    )\r
    return step, integrand, value\r
\r
\r
def is_numerical(value):\r
    """Whether the double integral was computed numerically, having no formula."""\r
    return isinstance(value, mpmath.mpf)\r
\r
\r
def double_latex(value):\r
    return rf"\\approx {shown(value)}" if is_numerical(value) else latex_value(value)\r
\r
\r
def boundary_numeric(field, pieces, method="tanh-sinh"):\r
    """∮_C P dx + Q dy computed numerically straight from the typed field, or\r
    None if a piece couldn't be integrated."""\r
    total = mpmath.mpf(0)\r
    for _, position, interval in pieces:\r
        value = numerical_integral(independent_integrand("vector", field, (X, Y), position), list(interval), method)\r
        if value is None:\r
            return None\r
        total += value\r
    return total\r
\r
\r
def agrees(first, second, tolerance=CHECK_TOLERANCE):\r
    with mpmath.workdps(CHECK_DIGITS):\r
        expected = mpmath.mpf(str(sympy.N(first, CHECK_DIGITS))) if isinstance(first, sympy.Basic) else first\r
        return abs(second - expected) <= tolerance * max(1, abs(expected))\r
\r
\r
def shown_number(value):\r
    return mpmath.nstr(value, 10).removesuffix(".0")\r
\r
\r
def line_check(field, pieces, exact, numeric):\r
    independent = boundary_numeric(field, pieces)\r
    if independent is None:\r
        return {"status": "unchecked", "detail": "The line integral couldn't be checked numerically."}, None\r
    if exact is not None:\r
        if agrees(exact, independent):\r
            return {\r
                "status": "verified",\r
                "detail": f"Integrating numerically around $C$, straight from the typed field, gives "\r
                f"\${shown_number(independent)}$, matching the exact answer.",\r
            }, independent\r
        return {\r
            "status": "failed",\r
            "detail": f"Integrating numerically around $C$ gives \${shown_number(independent)}$, which "\r
            "doesn't match. Treat this answer with caution.",\r
        }, independent\r
    other = boundary_numeric(field, pieces, "gauss-legendre")\r
    if other is not None and agrees(independent, other) and agrees(independent, numeric):\r
        return {\r
            "status": "numerical",\r
            "detail": f"There is no exact form along the boundary, so it was computed numerically: two "\r
            f"different methods (tanh-sinh and Gauss–Legendre quadrature) agree on "\r
            f"\${shown_number(independent)}$.",\r
        }, independent\r
    return {\r
        "status": "unchecked",\r
        "detail": "There is no exact form along the boundary, and two numerical methods didn't agree "\r
        "closely enough to confirm the decimal.",\r
    }, independent\r
\r
\r
def comparison(field, double_value, line_exact, line_numeric):\r
    """The last step, and the check that both sides agree (None when Green's\r
    theorem doesn't apply because F isn't defined everywhere)."""\r
    if is_numerical(double_value):\r
        # A numerical double integral is accurate to about one part in a million.\r
        equal = line_numeric is not None and agrees(double_value, line_numeric, ITERATED_AGREEMENT)\r
    elif line_exact is not None:\r
        equal = sympy.simplify(double_value - line_exact) == 0 or (\r
            line_numeric is not None and agrees(double_value, line_numeric)\r
        )\r
    else:\r
        equal = line_numeric is not None and agrees(double_value, line_numeric)\r
    value_shown = double_latex(double_value)\r
    if equal:\r
        step = make_step(\r
            "Compare the two sides",\r
            r"The line integral around $C$ equals the double integral over $D$, as Green's theorem says. "\r
            r"Often the double integral is the easier way to get it.",\r
            [\r
                r"\\oint_C P\\,dx + Q\\,dy",\r
                r"\\iint_D \\left(\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y}\\right) dA",\r
                value_shown,\r
            ],\r
        )\r
        computed = (\r
            f"The line integral, computed numerically around $C$ from the typed field, is \${shown_number(line_numeric)}$"\r
            if line_numeric is not None\r
            else f"The line integral, computed exactly around $C$, is \${value_shown}$"\r
        )\r
        check = {"status": "verified", "detail": f"{computed}, equal to the double integral, as Green's theorem says."}\r
        return step, check\r
    if not all(defined_everywhere(component) for component in field):\r
        step = make_step(\r
            "Compare the two sides",\r
            r"The two sides differ, so Green's theorem doesn't apply here: it needs $P$ and $Q$ with "\r
            r"continuous partial derivatives at every point of $D$, but $\\mathbf{F}$ isn't defined at "\r
            r"some point inside $D$ (where a denominator is $0$, for example). The line integral, computed "\r
            r"directly, is the answer.",\r
            [],\r
        )\r
        return step, None\r
    step = make_step(\r
        "Compare the two sides",\r
        r"The two sides should be equal by Green's theorem, but they differ. Treat these answers with caution.",\r
        [],\r
    )\r
    check = {\r
        "status": "failed",\r
        "detail": f"The line integral, computed numerically, is \${shown_number(line_numeric)}$, which doesn't "\r
        "match the double integral. Treat this answer with caution.",\r
    }\r
    return step, check\r
\r
\r
def solve_green(field, region):\r
    """Both sides of Green's theorem: the steps, the double integral's exact\r
    value, and the line integral's exact value (or None) and numerical value.\r
    Practice problems use it too."""\r
    statement = make_step(\r
        "Green's theorem",\r
        r"$C$ is the boundary of $D$, traced counterclockwise (with $D$ on the left), and "\r
        r"$\\mathbf{F} = \\langle P, Q \\rangle$. Green's theorem turns the line integral around $C$ "\r
        r"into a double integral over $D$.",\r
        [\r
            r"\\oint_C P\\,dx + Q\\,dy",\r
            r"\\iint_D \\left(\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y}\\right) dA",\r
        ],\r
    )\r
    first, curl = curl_step(field)\r
    report("Integrating over the region…")\r
    double_step, integrand, double_value = double_side(region, curl)\r
    pieces = boundary_pieces(region)\r
    line_step, line_exact, line_numeric = line_side(region, field, pieces)\r
    return {\r
        "steps": [statement, first, double_step, line_step],\r
        "curl": curl,\r
        "integrand": integrand,\r
        "double": double_value,\r
        "line": line_exact,\r
        "lineNumeric": line_numeric,\r
        "pieces": pieces,\r
    }\r
\r
\r
def region_latex(region):\r
    inside, outside = to_latex(region["inside"]), to_latex(region["outside"])\r
    low, high = (to_latex(bound) for bound in region["inner"])\r
    a, b = (to_latex(bound) for bound in region["outer"])\r
    return rf"D: {low} \\le {inside} \\le {high}, \\quad {a} \\le {outside} \\le {b}"\r
\r
\r
def green_graph(field, pieces):\r
    """Each piece of the boundary as points, in order, and the field's arrows."""\r
    curves = []\r
    for _, position, interval in pieces:\r
        _, (xs, ys) = curve_samples(position, interval, GRAPH_POINTS // 2)\r
        curves.append({"x": xs, "y": ys})\r
    xs = [x for curve in curves for x in curve["x"]]\r
    ys = [y for curve in curves for y in curve["y"]]\r
    return {"pieces": curves, "arrows": field_arrows(field, (X, Y), xs, ys)}\r
\r
\r
def green(request):\r
    field = parse_field(request.get("fieldLatex"))\r
    region = region_from(request)\r
    solved = solve_green(field, region)\r
    report("Checking the answer numerically…")\r
    checks = []\r
    if is_numerical(solved["double"]):\r
        checks.append(\r
            {\r
                "label": "Double integral",\r
                "check": numerical_answer_check(solved["double"], "the same method with twice as many points"),\r
            }\r
        )\r
    elif solved["integrand"] is not None:\r
        checks.append(\r
            {\r
                "label": "Double integral",\r
                "check": numerical_check(\r
                    solved["integrand"],\r
                    region["inside"],\r
                    region["outside"],\r
                    region["inner"],\r
                    region["outer"],\r
                    solved["double"],\r
                ),\r
            }\r
        )\r
    check, independent = line_check(field, solved["pieces"], solved["line"], solved["lineNumeric"])\r
    checks.append({"label": "Line integral", "check": check})\r
    compare_step, compare_check = comparison(field, solved["double"], solved["line"], independent)\r
    if compare_check is not None:\r
        checks.append({"label": "Green's theorem", "check": compare_check})\r
    line_shown = (\r
        latex_value(solved["line"])\r
        if solved["line"] is not None\r
        else rf"\\approx {mpmath.nstr(solved['lineNumeric'], 10)}"\r
    )\r
    equals = "" if solved["line"] is None else "="\r
    return {\r
        "ok": True,\r
        "operation": "green",\r
        "problemLatex": rf"\\oint_C P\\,dx + Q\\,dy, \\quad \\mathbf{{F}} = \\left\\langle {to_latex(field[0])}, "\r
        rf"{to_latex(field[1])} \\right\\rangle, \\quad {region_latex(region)}",\r
        "results": [\r
            {\r
                "label": "Double integral",\r
                "latex": rf"\\iint_D \\left(\\frac{{\\partial Q}}{{\\partial x}} - \\frac{{\\partial P}}{{\\partial y}}\\right) dA "\r
                rf"{'' if is_numerical(solved['double']) else '= '}{double_latex(solved['double'])}",\r
            },\r
            {"label": "Line integral around C", "latex": rf"\\oint_C P\\,dx + Q\\,dy {equals} {line_shown}"},\r
        ],\r
        "checks": checks,\r
        "steps": [*solved["steps"], compare_step],\r
        "graph": green_graph(field, solved["pieces"]),\r
    }\r
\r
\r
# ------------------------------------------------------------------ the lesson picture\r
\r
\r
def float_function(expression, variables):\r
    as_float = sympy.lambdify(variables, expression, modules="math")\r
    return lambda *values: float(as_float(*values))\r
\r
\r
def green_sweep(request):\r
    """The lesson picture: D filled in a little at a time, from o = a up to\r
    o = s, and at each position both sides of Green's theorem for the part\r
    filled so far, which agree all along.\r
\r
    The filled part D_s has the same description as D with b replaced by s, so\r
    its boundary is the low curve from a to s, the edge at s, the high curve\r
    back, and the edge at a. Everything here is numerical (Simpson's rule)."""\r
    field = parse_field(request.get("fieldLatex"))\r
    region = region_from(request)\r
    _, curl = curl_step(field)\r
    inside, outside = region["inside"], region["outside"]\r
    low, high = region["inner"]\r
\r
    def work(position, variables):\r
        """P dx + Q dy along position, a function of t (and maybe o)."""\r
        integrand = along_curve(field, (X, Y), position).dot(position.diff(T))\r
        return float_function(integrand, variables)\r
\r
    low_work = work(to_xy(region, low.subs(outside, T), T), (T,))\r
    high_work = work(to_xy(region, high.subs(outside, T), T), (T,))\r
    edge_work = work(to_xy(region, T, outside), (T, outside))\r
    point = to_xy(region, inside, outside)\r
    across = float_function(curl.subs({X: point[0], Y: point[1]}, simultaneous=True) * region["factor"], (inside, outside))\r
    low_at, high_at = float_function(low, (outside,)), float_function(high, (outside,))\r
    x_at, y_at = (float_function(coordinate, (inside, outside)) for coordinate in point)\r
\r
    def xy(i, o):\r
        return x_at(i, o), y_at(i, o)\r
\r
    a, b = (float(sympy.N(bound)) for bound in region["outer"])\r
\r
    def cross(o):\r
        """The line integral along the edge at o, from low(o) to high(o), and the\r
        inside integral of the integrand times the area factor across it."""\r
        lo, hi = low_at(o), high_at(o)\r
        if hi - lo < 1e-12:\r
            return 0.0, 0.0\r
        edge = simpson(lambda t: edge_work(t, o), lo, hi, CROSS_PIECES)\r
        inner = simpson(lambda i: across(i, o), lo, hi, CROSS_PIECES)\r
        return edge, inner\r
\r
    try:\r
        positions = [a + (b - a) * index / SWEEP_STEPS for index in range(SWEEP_STEPS + 1)]\r
        start_edge, previous_inner = cross(a)\r
        samples = []\r
        low_total = high_total = double_total = 0.0\r
        for index, s in enumerate(positions):\r
            end_edge, inner = cross(s)\r
            if index > 0:\r
                previous = positions[index - 1]\r
                low_total += simpson(low_work, previous, s, SIMPSON_PIECES)\r
                high_total += simpson(high_work, previous, s, SIMPSON_PIECES)\r
                _, middle = cross((previous + s) / 2)\r
                double_total += (s - previous) * (previous_inner + 4 * middle + inner) / 6\r
            previous_inner = inner\r
            # Counterclockwise in (x, y). For dx dy and polar regions the loop\r
            # low → edge at s → high → edge at a runs clockwise, so flip it.\r
            loop = low_total + end_edge - high_total - start_edge\r
            line = loop if region["kind"] == "dy dx" else -loop\r
            samples.append({"s": round(s, 6), "line": round(line, 6), "double": round(double_total, 6)})\r
        lows = [xy(low_at(s), s) for s in positions]\r
        highs = [xy(high_at(s), s) for s in positions]\r
        edges = [[xy(low_at(s) + (high_at(s) - low_at(s)) * k / 20, s) for k in range(21)] for s in positions]\r
        dots = curl_dots(curl, region, xy, low_at, high_at, a, b)\r
    except (ValueError, ZeroDivisionError, OverflowError, TypeError) as error:\r
        raise InputError("The picture couldn't be drawn: the field isn't defined everywhere in the region.") from error\r
    outline = green_graph(field, boundary_pieces(region))\r
    return {\r
        "ok": True,\r
        "operation": "greenSweep",\r
        "kind": region["kind"],\r
        "samples": samples,\r
        "pieces": outline["pieces"],\r
        "arrows": outline["arrows"],\r
        "curl": dots,\r
        "low": rounded_points(lows),\r
        "high": rounded_points(highs),\r
        "edges": [rounded_points(edge) for edge in edges],\r
    }\r
\r
\r
def rounded_points(points):\r
    return {"x": [round(x, 6) for x, _ in points], "y": [round(y, 6) for _, y in points]}\r
\r
\r
def curl_dots(curl, region, xy, low_at, high_at, a, b):\r
    """Q_x − P_y at a grid of points inside D: [x, y, value]."""\r
    curl_at = float_function(curl, (X, Y))\r
    dots = []\r
    for row in range(CURL_GRID):\r
        o = a + (b - a) * (row + 0.5) / CURL_GRID\r
        lo, hi = low_at(o), high_at(o)\r
        for column in range(CURL_GRID):\r
            x, y = xy(lo + (hi - lo) * (column + 0.5) / CURL_GRID, o)\r
            dots.append([round(x, 6), round(y, 6), round(curl_at(x, y), 6)])\r
    return dots\r
`,"./python/mathlab/integral_steps.py":`"""Step-by-step integrals, from the rule tree SymPy's manualintegrate builds.\r
\r
manualintegrate solves integrals with the techniques taught in calculus\r
courses (substitution, integration by parts, partial fractions, ...) and\r
records which rule it used at each step. This module picks the simplest\r
solution when there are several and turns its rules into explained steps.\r
"""\r
\r
import dataclasses\r
import re\r
\r
import sympy\r
from sympy.integrals import manualintegrate\r
\r
from mathlab.expressions import (\r
    differential_latex,\r
    factor_latex,\r
    power_base_latex,\r
    to_latex,\r
    with_absolute_value_logs,\r
)\r
from mathlab.steps import make_step\r
from mathlab.trig_substitution import (\r
    SecCubedRule,\r
    TextbookTrigSubstitutionRule,\r
    sec_cubed_rule,\r
    trig_substitution,\r
)\r
\r
# Solutions with more rules than this are too long to read as steps.\r
MAX_STEP_COUNT = 60\r
\r
STANDARD_LABELS = {\r
    "SinRule": "Integral of sine",\r
    "CosRule": "Integral of cosine",\r
    "Sec2Rule": "Integral of sec²",\r
    "Csc2Rule": "Integral of csc²",\r
    "SecTanRule": "Integral of sec · tan",\r
    "CscCotRule": "Integral of csc · cot",\r
    "SinhRule": "Integral of sinh",\r
    "CoshRule": "Integral of cosh",\r
    "ArctanRule": "Arctangent form",\r
    "ArcsinRule": "Arcsine form",\r
    "ArcsinhRule": "Inverse sinh form",\r
}\r
\r
SPECIAL_FUNCTION_RULES = (\r
    "ErfRule",\r
    "FresnelSRule",\r
    "FresnelCRule",\r
    "EiRule",\r
    "SiRule",\r
    "CiRule",\r
    "ChiRule",\r
    "ShiRule",\r
    "LiRule",\r
    "UpperGammaRule",\r
    "PolylogRule",\r
    "EllipticFRule",\r
    "EllipticERule",\r
)\r
\r
\r
def child_rules(rule):\r
    for field in dataclasses.fields(rule):\r
        value = getattr(rule, field.name)\r
        if isinstance(value, manualintegrate.Rule):\r
            yield value\r
        elif isinstance(value, list):\r
            yield from (item for item in value if isinstance(item, manualintegrate.Rule))\r
\r
\r
def rule_count(rule):\r
    return 1 + sum(rule_count(child) for child in child_rules(rule))\r
\r
\r
def substitution_size(rule):\r
    """How complicated the substitutions are, to prefer u = x^2 over u = e^(x^2)."""\r
    own = sympy.count_ops(rule.u_func) if isinstance(rule, manualintegrate.URule) else 0\r
    return own + sum(substitution_size(child) for child in child_rules(rule))\r
\r
\r
def with_children(rule, change):\r
    """rule with change applied to each of its child rules."""\r
    changes = {}\r
    for field in dataclasses.fields(rule):\r
        value = getattr(rule, field.name)\r
        if isinstance(value, manualintegrate.Rule):\r
            changes[field.name] = change(value)\r
        elif isinstance(value, list) and any(isinstance(item, manualintegrate.Rule) for item in value):\r
            changes[field.name] = [\r
                change(item) if isinstance(item, manualintegrate.Rule) else item for item in value\r
            ]\r
    return dataclasses.replace(rule, **changes) if changes else rule\r
\r
\r
def choose_alternatives(rule):\r
    """Replace each AlternativeRule with its simplest alternative, recursively."""\r
    if isinstance(rule, manualintegrate.AlternativeRule):\r
        candidates = [choose_alternatives(alternative) for alternative in rule.alternatives]\r
        return min(\r
            candidates,\r
            key=lambda candidate: (\r
                candidate.contains_dont_know(),\r
                rule_count(candidate),\r
                substitution_size(candidate),\r
            ),\r
        )\r
    return with_children(rule, choose_alternatives)\r
\r
\r
# Rules that a textbook trigonometric substitution replaces: SymPy's shortcut\r
# formulas for square roots of quadratics, its own flawed version of the\r
# substitution, and integrals it gave up on.\r
REPLACED_BY_TRIG_SUBSTITUTION = (\r
    manualintegrate.SqrtQuadraticRule,\r
    manualintegrate.SqrtQuadraticDenomRule,\r
    manualintegrate.TrigSubstitutionRule,\r
    manualintegrate.DontKnowRule,\r
)\r
\r
\r
def with_trig_substitutions(rule):\r
    """rule with textbook trigonometric substitutions, and ∫ sec³ by parts,\r
    wherever they apply, recursively."""\r
    if isinstance(rule, REPLACED_BY_TRIG_SUBSTITUTION) and not isinstance(rule, TextbookTrigSubstitutionRule):\r
        replacement = trig_substitution(rule.integrand, rule.variable)\r
        if replacement is None and isinstance(rule, manualintegrate.DontKnowRule):\r
            replacement = sec_cubed_rule(rule.integrand, rule.variable)\r
        return rule if replacement is None else replacement\r
    return with_children(rule, with_trig_substitutions)\r
\r
\r
def find_integral_rule(function, variable):\r
    """Return (rule, antiderivative) solved with textbook rules, or None if there is no such solution."""\r
    try:\r
        rule = with_trig_substitutions(choose_alternatives(manualintegrate.integral_steps(function, variable)))\r
        if rule.contains_dont_know():\r
            return None\r
        return rule, rule.eval()\r
    except Exception:  # manualintegrate fails in many ways on integrals it cannot do.\r
        return None\r
\r
\r
def explain_integral(rule, use_absolute_logs):\r
    """Return the list of steps explaining rule.\r
\r
    use_absolute_logs writes ln|u| instead of ln(u), to match the final answer.\r
    """\r
    present = with_absolute_value_logs if use_absolute_logs else (lambda expression: expression)\r
    return [explain_rule(rule, present)]\r
\r
\r
def integral_of(integrand, variable):\r
    return to_latex(sympy.Integral(integrand, variable))\r
\r
\r
def result_latex(rule, present):\r
    return to_latex(present(rule.eval()))\r
\r
\r
def explain_rule(rule, present):\r
    for rule_type in type(rule).__mro__:\r
        explainer = EXPLAINERS.get(rule_type)\r
        if explainer is not None:\r
            return explainer(rule, present)\r
    return explain_other(rule, present)\r
\r
\r
def explain_constant(rule, present):\r
    return make_step(\r
        "Constant rule",\r
        rf"The integral of a constant $c$ is $c\\,{to_latex(rule.variable)}$.",\r
        [integral_of(rule.integrand, rule.variable), result_latex(rule, present)],\r
    )\r
\r
\r
def explain_constant_times(rule, present):\r
    return make_step(\r
        "Constant multiple rule",\r
        f"Move the constant \${to_latex(rule.constant)}$ outside the integral.",\r
        [\r
            integral_of(rule.integrand, rule.variable),\r
            rf"{factor_latex(rule.constant)} {integral_of(rule.other, rule.variable)}",\r
            result_latex(rule, present),\r
        ],\r
        [explain_rule(rule.substep, present)],\r
    )\r
\r
\r
def explain_power(rule, present):\r
    note = ""\r
    if not (rule.exp.is_integer and rule.exp.is_positive):\r
        power_form = rf"{power_base_latex(rule.base)}^{{{to_latex(rule.exp)}}}"\r
        note = f" Here \${to_latex(rule.integrand)} = {power_form}$."\r
    return make_step(\r
        "Power rule",\r
        r"Raise the power by one and divide by the new power: "\r
        rf"$\\int x^{{n}}\\,dx = \\frac{{x^{{n+1}}}}{{n+1}}$ for $n \\neq -1$.{note}",\r
        [integral_of(rule.integrand, rule.variable), result_latex(rule, present)],\r
    )\r
\r
\r
def explain_reciprocal(rule, _present):\r
    # ln|u| is the textbook antiderivative of 1/u, whatever the final answer uses.\r
    return make_step(\r
        "Reciprocal rule",\r
        r"$\\int \\frac{1}{u}\\,du = \\ln|u|$, because the derivative of $\\ln|u|$ is $\\frac{1}{u}$.",\r
        [integral_of(rule.integrand, rule.variable), to_latex(with_absolute_value_logs(rule.eval()))],\r
    )\r
\r
\r
def explain_exp(rule, present):\r
    variable = to_latex(rule.variable)\r
    if rule.base == sympy.E:\r
        explanation = rf"$e^{{{variable}}}$ is its own derivative, so it is also its own antiderivative."\r
    else:\r
        explanation = r"$\\int a^{x}\\,dx = \\frac{a^{x}}{\\ln a}$ for a constant base $a$."\r
    return make_step(\r
        "Exponential rule",\r
        explanation,\r
        [integral_of(rule.integrand, rule.variable), result_latex(rule, present)],\r
    )\r
\r
\r
def explain_add(rule, present):\r
    terms = [substep.integrand for substep in rule.substeps]\r
    return make_step(\r
        "Sum rule",\r
        "Integrate each term separately, then add the results.",\r
        [\r
            integral_of(rule.integrand, rule.variable),\r
            " + ".join(integral_of(term, rule.variable) for term in terms),\r
            result_latex(rule, present),\r
        ],\r
        [explain_rule(substep, present) for substep in rule.substeps],\r
    )\r
\r
\r
def renamed(value, old, new):\r
    """A rule (or a part of one) with the symbol old replaced by new\r
    everywhere in it, including the rules under it."""\r
    if dataclasses.is_dataclass(value) and not isinstance(value, type):\r
        changes = {field.name: renamed(getattr(value, field.name), old, new) for field in dataclasses.fields(value)}\r
        return dataclasses.replace(value, **changes)\r
    if isinstance(value, sympy.Basic):\r
        return value.xreplace({old: new})\r
    if isinstance(value, (list, tuple)):\r
        return type(value)(renamed(item, old, new) for item in value)\r
    return value\r
\r
\r
# Names for a substitution's new variable, in the order they are tried.\r
SUBSTITUTION_NAMES = ("u", "w", "s")\r
\r
\r
def explain_substitution(rule, present):\r
    variable = rule.variable\r
    u_latex = to_latex(rule.u_func)\r
    du = sympy.diff(rule.u_func, variable)\r
    inner = rule.substep\r
    # SymPy always calls the new variable u. When the integral already has a\r
    # u, like a surface's r(u, v), that would read "Let u = cos u", so the\r
    # new variable gets the first name that isn't taken.\r
    taken = {symbol.name for symbol in rule.integrand.free_symbols | {variable}}\r
    # Integrating in u or v means a surface r(u, v), whose other parameter\r
    # may already be integrated out but is still part of the problem.\r
    if variable.name in ("u", "v"):\r
        taken |= {"u", "v"}\r
    name = next(candidate for candidate in SUBSTITUTION_NAMES if candidate not in taken)\r
    u_var = rule.u_var\r
    if name != "u":\r
        new_var = sympy.Dummy(name, real=True)\r
        inner = renamed(inner, u_var, new_var)\r
        u_var = new_var\r
    return make_step(\r
        "Substitution",\r
        rf"Let \${name} = {u_latex}$, so $d{name} = {differential_latex(du, variable)}$. Rewrite the "\r
        rf"integral in terms of \${name}$, integrate, then put \${name} = {u_latex}$ back.",\r
        [\r
            integral_of(rule.integrand, variable),\r
            integral_of(inner.integrand, u_var),\r
            to_latex(present(inner.eval())),\r
            result_latex(rule, present),\r
        ],\r
        [explain_rule(inner, present)],\r
    )\r
\r
\r
def explain_parts(rule, present, variable=None):\r
    """Explain one integration by parts.\r
\r
    Inside cyclic integration by parts, SymPy leaves the rule's variable and\r
    remaining integral empty, so the parent passes the variable and shows the math.\r
    """\r
    variable = rule.variable if rule.variable is not None else variable\r
    v = rule.v_step.eval()\r
    du = sympy.diff(rule.u, variable)\r
    explanation = (\r
        rf"Use $\\int u\\,dv = uv - \\int v\\,du$ with $u = {to_latex(rule.u)}$ and "\r
        rf"$dv = {differential_latex(rule.dv, variable)}$. Then "\r
        rf"$du = {differential_latex(du, variable)}$ and $v = {to_latex(present(v))}$."\r
    )\r
    if rule.second_step is None:\r
        return make_step("Integration by parts", explanation, [])\r
    return make_step(\r
        "Integration by parts",\r
        explanation,\r
        [\r
            integral_of(rule.integrand, variable),\r
            rf"{to_latex(present(rule.u * v))} - {integral_of(rule.second_step.integrand, variable)}",\r
            result_latex(rule, present),\r
        ],\r
        [explain_rule(rule.second_step, present)],\r
    )\r
\r
\r
def explain_cyclic_parts(rule, present):\r
    return make_step(\r
        "Integration by parts (cyclic)",\r
        "Integrating by parts twice brings back the original integral. Move it to the "\r
        "left-hand side and solve for it.",\r
        [integral_of(rule.integrand, rule.variable), result_latex(rule, present)],\r
        [explain_parts(parts_rule, present, rule.variable) for parts_rule in rule.parts_rules],\r
    )\r
\r
\r
def explain_rewrite(rule, present):\r
    variable = rule.variable\r
    equation = f"{to_latex(rule.integrand)} = {to_latex(rule.rewritten)}"\r
    # Partial fractions split a fraction with the variable in its denominator;\r
    # multiplying out a polynomial, like t²(t² - 3), is only a rewrite.\r
    _, denominator = sympy.fraction(sympy.together(rule.integrand))\r
    is_partial_fractions = (\r
        rule.integrand.is_rational_function(variable)\r
        and denominator.has(variable)\r
        and len(sympy.Add.make_args(sympy.expand(rule.rewritten))) > 1\r
    )\r
    if is_partial_fractions:\r
        label, explanation = "Partial fractions", f"Split the fraction into simpler ones: \${equation}$."\r
    else:\r
        label, explanation = "Rewrite", f"Rewrite the integrand: \${equation}$."\r
    return make_step(\r
        label,\r
        explanation,\r
        [\r
            integral_of(rule.integrand, variable),\r
            integral_of(rule.rewritten, variable),\r
            result_latex(rule, present),\r
        ],\r
        [explain_rule(rule.substep, present)],\r
    )\r
\r
\r
# The identity each substitution uses to clear the square root.\r
TRIG_IDENTITIES = {\r
    sympy.sin: r"$1 - \\sin^2\\theta = \\cos^2\\theta$",\r
    sympy.tan: r"$1 + \\tan^2\\theta = \\sec^2\\theta$",\r
    sympy.sec: r"$\\sec^2\\theta - 1 = \\tan^2\\theta$",\r
}\r
\r
\r
def explain_trig_substitution(rule, present):\r
    theta, x = to_latex(rule.theta), to_latex(rule.variable)\r
    trig = rule.func.as_coeff_Mul()[1]\r
    identity = TRIG_IDENTITIES.get(type(trig))\r
    clears = f"the identity {identity} turns the square root" if identity else "this turns the square root"\r
    differential = to_latex(sympy.diff(rule.func, rule.theta))\r
    explanation = (\r
        rf"Let \${x} = {to_latex(rule.func)}$, so $d{x} = {differential}\\, d{theta}$; {clears} into a "\r
        rf"trigonometric function. Integrate in \${theta}$, then convert back to \${x}$ with a right "\r
        "triangle."\r
    )\r
    if rule.restriction is not True:\r
        explanation += rf" The answer holds for \${to_latex(rule.restriction)}$."\r
    return make_step(\r
        "Trigonometric substitution",\r
        explanation,\r
        [\r
            integral_of(rule.integrand, rule.variable),\r
            integral_of(rule.rewritten, rule.theta),\r
            result_latex(rule, present),\r
        ],\r
        [explain_rule(rule.substep, present)],\r
    )\r
\r
\r
def explain_sec_cubed(rule, present):\r
    t = to_latex(rule.variable)\r
    return make_step(\r
        "Integration by parts (cyclic)",\r
        rf"Integrate by parts with $u = \\sec {t}$ and $dv = \\sec^2 {t}\\, d{t}$, then write "\r
        rf"$\\tan^2 {t} = \\sec^2 {t} - 1$. That brings back $I = \\int \\sec^3 {t}\\, d{t}$: "\r
        rf"$I = \\sec {t} \\tan {t} - I + \\int \\sec {t}\\, d{t}$, so "\r
        rf"$2I = \\sec {t} \\tan {t} + \\ln\\left|\\sec {t} + \\tan {t}\\right|$.",\r
        [integral_of(rule.integrand, rule.variable), result_latex(rule, present)],\r
    )\r
\r
\r
def explain_special_function(rule, present):\r
    return make_step(\r
        "Special function",\r
        "This integral has no antiderivative made of elementary functions (powers, roots, "\r
        "exponentials, logarithms, and trig functions), so the answer uses a special function "\r
        "defined by an integral like this one.",\r
        [integral_of(rule.integrand, rule.variable), result_latex(rule, present)],\r
    )\r
\r
\r
def explain_standard(rule, present):\r
    antiderivative = present(rule.eval())\r
    return make_step(\r
        STANDARD_LABELS.get(type(rule).__name__, "Standard integral"),\r
        rf"Differentiating \${to_latex(antiderivative)}$ gives \${to_latex(rule.integrand)}$, "\r
        "so it is an antiderivative.",\r
        [integral_of(rule.integrand, rule.variable), to_latex(antiderivative)],\r
    )\r
\r
\r
def explain_other(rule, present):\r
    name = re.sub(r"(?<!^)(?=[A-Z])", " ", type(rule).__name__).lower().capitalize()\r
    math = []\r
    if rule.integrand is not None:\r
        math = [integral_of(rule.integrand, rule.variable), result_latex(rule, present)]\r
    return make_step(name, "", math, [explain_rule(child, present) for child in child_rules(rule)])\r
\r
\r
EXPLAINERS = {\r
    manualintegrate.ConstantRule: explain_constant,\r
    manualintegrate.ConstantTimesRule: explain_constant_times,\r
    manualintegrate.PowerRule: explain_power,\r
    manualintegrate.ReciprocalRule: explain_reciprocal,\r
    manualintegrate.ExpRule: explain_exp,\r
    manualintegrate.AddRule: explain_add,\r
    manualintegrate.URule: explain_substitution,\r
    manualintegrate.PartsRule: explain_parts,\r
    manualintegrate.CyclicPartsRule: explain_cyclic_parts,\r
    manualintegrate.RewriteRule: explain_rewrite,\r
    manualintegrate.TrigSubstitutionRule: explain_trig_substitution,\r
    SecCubedRule: explain_sec_cubed,\r
    manualintegrate.AtomicRule: explain_standard,\r
}\r
for _rule_name in SPECIAL_FUNCTION_RULES:\r
    if hasattr(manualintegrate, _rule_name):\r
        EXPLAINERS[getattr(manualintegrate, _rule_name)] = explain_special_function\r
`,"./python/mathlab/integral_strategies.py":`"""Extra integration strategies, tried when the textbook rules alone fail.\r
\r
SymPy's general algorithms can run for many minutes on integrals a student\r
could do by hand with the right rewrite. This module does those rewrites:\r
\r
Trig with one angle. In 7 sin^2(2x+3) / cos^3(2x-3), substitute u = 2x - 3\r
(the angle in the denominator), expand sin(u + 6) with the angle-addition\r
formula, and write each term with tan and sec. The pieces are then standard\r
integrals. This finishes in about a second, while SymPy alone did not finish\r
in five minutes.\r
"""\r
\r
import sympy\r
from sympy.integrals.manualintegrate import manualintegrate\r
\r
from mathlab.expressions import X, differential_latex, to_latex\r
from mathlab.steps import make_step\r
\r
U = sympy.Dummy("u", real=True)\r
\r
\r
def trig_angles(function):\r
    return {atom.args[0] for atom in function.atoms(sympy.sin, sympy.cos, sympy.tan, sympy.sec, sympy.csc, sympy.cot)}\r
\r
\r
def tan_sec_term(term):\r
    """sin(t)^a / cos(t)^b with b >= a becomes tan(t)^a sec(t)^(b - a);\r
    any other 1/cos(t)^b becomes sec(t)^b."""\r
    powers = term.as_powers_dict()\r
    for factor, exponent in powers.items():\r
        if isinstance(factor, sympy.cos) and exponent.is_negative:\r
            angle = factor.args[0]\r
            sine = sympy.sympify(powers.get(sympy.sin(angle), 0))\r
            cosine = -exponent\r
            if sine.is_nonnegative and sine <= cosine:\r
                rest = term / (sympy.sin(angle) ** sine * sympy.cos(angle) ** exponent)\r
                return rest * sympy.tan(angle) ** sine * sympy.sec(angle) ** (cosine - sine)\r
    return term\r
\r
\r
def with_tan_and_sec(expression):\r
    return sympy.Add(*(tan_sec_term(term) for term in sympy.Add.make_args(sympy.expand(expression))))\r
\r
\r
def finish_remaining_integrals(expression):\r
    """Do any integrals the textbook rules left undone; each is small by now."""\r
    return expression.replace(\r
        lambda part: isinstance(part, sympy.Integral),\r
        lambda part: sympy.integrate(part.function, *part.limits),\r
    )\r
\r
\r
def integrate_with_one_angle(function):\r
    """Return (antiderivative, steps), or None if this strategy doesn't apply.\r
\r
    Applies when the trig functions' angles are linear in x with the same\r
    slope, like 2x + 3 and 2x - 3, and some trig function is in a denominator.\r
    """\r
    angles = trig_angles(function)\r
    linear = [angle for angle in angles if angle.is_polynomial(X) and sympy.degree(angle, X) == 1]\r
    if not angles or len(linear) != len(angles):\r
        return None\r
    slopes = {sympy.Poly(angle, X).coeffs()[0] for angle in linear}\r
    in_denominator = {\r
        power.base.args[0]\r
        for power in function.atoms(sympy.Pow)\r
        if power.exp.is_negative and isinstance(power.base, (sympy.sin, sympy.cos))\r
    }\r
    if len(slopes) != 1 or not in_denominator:\r
        return None\r
    slope = slopes.pop()\r
    angle = sorted(in_denominator, key=str)[0]\r
    x_in_terms_of_u = sympy.solve(sympy.Eq(angle, U), X)[0]\r
    expanded = sympy.expand(sympy.expand_trig(function.subs(X, x_in_terms_of_u) / slope))\r
    rewritten = with_tan_and_sec(expanded)\r
    in_u = finish_remaining_integrals(manualintegrate(rewritten, U))\r
    if in_u.has(sympy.Integral):\r
        return None\r
    antiderivative = in_u.subs(U, angle)\r
    steps = [\r
        make_step(\r
            "Substitution",\r
            rf"Let $u = {to_latex(angle)}$, the angle in the denominator, so "\r
            rf"$du = {differential_latex(slope, X)}$. Write every other angle in terms of $u$ "\r
            r"and expand it with the angle-addition formulas, such as "\r
            r"$\\sin(a + b) = \\sin a \\cos b + \\cos a \\sin b$.",\r
            [to_latex(sympy.Integral(function, X)), to_latex(sympy.Integral(expanded, U))],\r
        ),\r
        make_step(\r
            "Rewrite with tan and sec",\r
            r"Divide through by the cosines: $\\frac{\\sin u}{\\cos u} = \\tan u$ and "\r
            r"$\\frac{1}{\\cos u} = \\sec u$. Each term becomes a standard integral.",\r
            [to_latex(sympy.Integral(expanded, U)), to_latex(sympy.Integral(rewritten, U))],\r
        ),\r
        make_step(\r
            "Integrate term by term",\r
            r"Use the standard integrals of $\\sec u$, $\\sec u \\tan u$, $\\sec^{2} u$, and "\r
            r"$\\tan^{2} u \\sec u$ (by parts), then substitute "\r
            rf"$u = {to_latex(angle)}$ back.",\r
            [to_latex(sympy.Integral(rewritten, U)), to_latex(in_u), to_latex(antiderivative)],\r
        ),\r
    ]\r
    return antiderivative, steps\r
`,"./python/mathlab/latex_input.py":`"""Translate LaTeX from the math input box (MathLive) into text the parser reads.\r
\r
The box shows real math, so the translation follows how a textbook reads what\r
is on screen: sin x cos x is sin(x)·cos(x), sin 2x is sin(2x), sin²x is\r
(sin x)², sin⁻¹x is arcsin x, and log₂ x is log base 2 of x. Only known\r
commands are translated; anything else is reported, never passed through.\r
"""\r
\r
import re\r
\r
from mathlab.expressions import InputError\r
\r
TOKEN = re.compile(r"\\\\[A-Za-z]+|\\\\.|\\d+(?:\\.\\d+)?|\\S")\r
\r
FUNCTIONS = {\r
    **{\r
        name: name\r
        for name in (\r
            "sin cos tan sec csc cot sinh cosh tanh coth arcsin arccos arctan ln log exp"\r
        ).split()\r
    },\r
    "arcsec": "arcsec",\r
    "arccsc": "arccsc",\r
    "arccot": "arccot",\r
}\r
\r
# Functions whose -1 power means the inverse function: sin⁻¹ x is arcsin x.\r
INVERTIBLE = set("sin cos tan sec csc cot sinh cosh tanh".split())\r
\r
# Functions spelled with \\operatorname{...}.\r
OPERATOR_NAMES = {\r
    "sech",\r
    "csch",\r
    "coth",\r
    "arcsec",\r
    "arccsc",\r
    "arccot",\r
    "arcsinh",\r
    "arccosh",\r
    "arctanh",\r
    "sgn",\r
    "sign",\r
    "erf",\r
    "floor",\r
    "ceil",\r
    "abs",\r
}\r
\r
GREEK = {\r
    "alpha",\r
    "theta",\r
    "phi",\r
    "varphi",\r
    "omega",\r
    "lambda",\r
    "mu",\r
    "sigma",\r
    "tau",\r
    "rho",\r
    "delta",\r
    "epsilon",\r
    "varepsilon",\r
    "psi",\r
    "xi",\r
    "eta",\r
    "kappa",\r
    "nu",\r
}\r
GREEK_SPELLINGS = {"lambda": "lamda", "varphi": "phi", "varepsilon": "epsilon"}\r
\r
SYMBOLS = {\r
    r"\\pi": "pi",\r
    r"\\infty": "oo",\r
    r"\\cdot": "*",\r
    r"\\times": "*",\r
    r"\\ast": "*",\r
    r"\\div": "/",\r
    r"\\exponentialE": "e",\r
    r"\\Gamma": "gamma",\r
    r"\\lvert": "|",\r
    r"\\rvert": "|",\r
    r"\\vert": "|",\r
    r"\\mid": "|",\r
}\r
\r
# Spacing and size commands, which don't change the math (they can arrive in\r
# pasted LaTeX).\r
SPACING = {r"\\,", r"\\;", r"\\:", r"\\!", r"\\ ", r"\\quad", r"\\qquad", r"\\displaystyle", r"\\textstyle"}\r
\r
# Brackets. \\mleft and \\mright are MathLive's spellings of \\left and \\right.\r
LEFT_COMMANDS = {r"\\left", r"\\mleft"}\r
RIGHT_COMMANDS = {r"\\right", r"\\mright"}\r
OPENING_TOKENS = {"(", "[", *LEFT_COMMANDS}\r
CLOSING_TOKENS = {")", "]", *RIGHT_COMMANDS}\r
ABSOLUTE_VALUE_BARS = {"|", r"\\vert", r"\\lvert"}\r
\r
# A function's argument ends at these, so sin x cos x is sin(x)·cos(x).\r
ARGUMENT_ENDS = {"+", "-", "=", ",", "/", "}", r"\\cdot", r"\\times", r"\\div", *CLOSING_TOKENS}\r
\r
\r
class LatexReader:\r
    def __init__(self, latex):\r
        self.tokens = TOKEN.findall(latex)\r
        self.position = 0\r
\r
    def peek(self):\r
        return self.tokens[self.position] if self.position < len(self.tokens) else None\r
\r
    def take(self):\r
        token = self.peek()\r
        if token is None:\r
            raise InputError("The expression seems to be unfinished.")\r
        self.position += 1\r
        return token\r
\r
    def skip_spacing(self):\r
        while self.peek() in SPACING:\r
            self.position += 1\r
\r
    def read(self, stop=lambda token: False):\r
        """Read until stop(token) is true or the input ends; return plain text."""\r
        parts = []\r
        while True:\r
            self.skip_spacing()\r
            token = self.peek()\r
            if token is None or stop(token):\r
                return " ".join(parts)\r
            parts.append(self.atom())\r
\r
    def group(self):\r
        """One argument: {...} or a single item, like the 2 in x^2."""\r
        self.skip_spacing()\r
        if self.peek() == "{":\r
            self.take()\r
            text = self.read(lambda token: token == "}")\r
            self.take()\r
            return text\r
        return self.atom()\r
\r
    def delimited(self):\r
        """A bracketed group, as text with its brackets.\r
\r
        Brackets pair up by counting, not by kind. The math box can store\r
        7(sin(2x+3))^2 as 7( \\\\sin\\\\left(2x+3) \\\\right)^2 -- the ) typed\r
        inside sin's brackets closes them, and sin's \\\\right) closes the\r
        first (. Pairing by kind would misread that; counting matches what\r
        is on screen.\r
        """\r
        token = self.take()\r
        is_absolute_value = False\r
        if token in LEFT_COMMANDS:\r
            bracket = self.take()\r
            is_absolute_value = bracket in ABSOLUTE_VALUE_BARS\r
        parts = []\r
        while True:\r
            self.skip_spacing()\r
            next_token = self.peek()\r
            if next_token is None:\r
                raise InputError("A bracket is never closed. Add the missing ).")\r
            if next_token in CLOSING_TOKENS:\r
                self.take()\r
                if next_token in RIGHT_COMMANDS:\r
                    self.take()  # The bracket's shape, such as ) or |.\r
                inner = " ".join(parts)\r
                return f"abs({inner})" if is_absolute_value else f"({inner})"\r
            parts.append(self.atom())\r
\r
    def function(self, name):\r
        """A function and its argument, following textbook conventions."""\r
        self.skip_spacing()\r
        power = None\r
        base = None\r
        if self.peek() == "_" and name == "log":\r
            self.take()\r
            base = self.group()\r
        if self.peek() == "^":\r
            self.take()\r
            power = self.group()\r
        self.skip_spacing()\r
        if self.peek() in OPENING_TOKENS:\r
            argument = self.delimited()\r
        else:\r
            argument = f"({self.read(lambda token: token in ARGUMENT_ENDS or self.is_function(token))})"\r
            if argument == "()":\r
                raise InputError(f"{name} needs something to act on, like {name}(x).")\r
        if name in INVERTIBLE and power is not None and power.replace(" ", "") in ("-1", "(-1)"):\r
            # sin⁻¹ x means arcsin x, not 1/sin x.\r
            name, power = f"arc{name}", None\r
        call = f"log({argument}, {base})" if base is not None else f"{name}({argument})"\r
        return f"({call})^({power})" if power is not None else call\r
\r
    def is_function(self, token):\r
        if token == r"\\operatorname":\r
            return True\r
        return token.startswith("\\\\") and token[1:] in FUNCTIONS\r
\r
    def atom(self):\r
        token = self.take()\r
        if token in OPENING_TOKENS:\r
            self.position -= 1\r
            return self.delimited()\r
        if token in CLOSING_TOKENS or token == "}":\r
            raise InputError("There's an extra closing bracket.")\r
        if token == r"\\placeholder":\r
            raise InputError("Fill in the empty boxes first.")\r
        if token == "{":\r
            text = self.read(lambda next_token: next_token == "}")\r
            self.take()\r
            return f"({text})"\r
        if token == "^":\r
            return f"^({self.group()})"\r
        if token == "_":\r
            raise InputError("Subscripts aren't supported here, except in log_b.")\r
        if token in (r"\\frac", r"\\dfrac", r"\\tfrac"):\r
            numerator = self.group()\r
            denominator = self.group()\r
            return f"(({numerator})/({denominator}))"\r
        if token == r"\\sqrt":\r
            if self.peek() == "[":\r
                self.take()\r
                index = self.read(lambda next_token: next_token == "]")\r
                self.take()\r
                return f"root({self.group()}, {index})"\r
            return f"sqrt({self.group()})"\r
        if token == r"\\operatorname":\r
            name = self.group().replace(" ", "")\r
            if name not in OPERATOR_NAMES:\r
                raise InputError(f"I don't know the function {name} yet.")\r
            return self.function(name)\r
        if token in (r"\\mathrm", r"\\text", r"\\mathit"):\r
            text = self.group().replace(" ", "")\r
            if text in ("e", "d", "x", "y") or text in FUNCTIONS:\r
                return self.function(text) if text in FUNCTIONS else text\r
            raise InputError(f'I can\\'t read the text "{text}" here.')\r
        if token.startswith("\\\\") and token[1:] in FUNCTIONS:\r
            return self.function(FUNCTIONS[token[1:]])\r
        if token.startswith("\\\\") and token[1:] in GREEK:\r
            return GREEK_SPELLINGS.get(token[1:], token[1:])\r
        if token in SYMBOLS:\r
            return SYMBOLS[token]\r
        if token in SPACING:\r
            return ""\r
        if token.startswith("\\\\"):\r
            raise InputError(f"I can't read {token} yet.")\r
        return token\r
\r
\r
def latex_to_text(latex):\r
    """Plain text for the parser, from LaTeX typed in the math input box."""\r
    reader = LatexReader(latex)\r
    text = reader.read()\r
    if reader.peek() is not None:\r
        raise InputError("Check the brackets: one of them doesn't pair up.")\r
    return text\r
`,"./python/mathlab/line_integrals.py":`"""Line integrals along a curve r(t), a ≤ t ≤ b, in the plane or in space.\r
\r
A line integral of a function adds up f times length along the curve:\r
∫_C f ds = ∫_a^b f(r(t)) |r'(t)| dt. A line integral of a vector field adds up\r
the part of F along the curve, times length: ∫_C F · dr = ∫_a^b F(r(t)) · r'(t) dt,\r
the work F does on a particle moving along C.\r
\r
When F is conservative, F = ∇f for a potential function f, and the\r
fundamental theorem for line integrals gives ∫_C F · dr = f(r(b)) - f(r(a)):\r
the answer depends only on where the curve starts and ends.\r
"""\r
\r
import math\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.checks import numeric_function\r
from mathlab.curves import (\r
    integrate_piece,\r
    latex_value,\r
    numerical_cross_check,\r
    numerical_integral,\r
    parse_curve_function,\r
    parse_interval,\r
)\r
from mathlab.expressions import X, Y, Z, T, InputError, to_latex\r
from mathlab.latex_input import latex_to_text\r
from mathlab.parsing import parse_function\r
from mathlab.progress import report\r
from mathlab.space_curves import magnitude, tidy\r
from mathlab.steps import make_step, separate\r
from mathlab.tangent import only_variables\r
from mathlab.vectors import vector_latex\r
\r
CHECK_DIGITS = 30\r
CHECK_TOLERANCE = mpmath.mpf("1e-12")\r
# An exact antiderivative is tried only for integrands with at most this many\r
# operations; longer ones are integrated numerically (as for arc length).\r
EXACT_LIMIT = 40\r
GRAPH_POINTS = 241\r
# Field arrows in the plane: a grid this many on a side, over the curve's box.\r
ARROW_GRID = 9\r
# The lesson picture: positions along the curve, and Simpson's rule with this\r
# many pieces between neighboring positions for the integral so far.\r
TRACE_STEPS = 60\r
SIMPSON_PIECES = 8\r
# Functions defined (and smooth) at every point, so a field built from them\r
# with curl 0 is conservative everywhere.\r
EVERYWHERE = (sympy.exp, sympy.sin, sympy.cos, sympy.sinh, sympy.cosh)\r
\r
\r
def parse_component(text, name, variables):\r
    if not isinstance(text, str) or text.strip() == "":\r
        raise InputError(f"Enter {name}.")\r
    try:\r
        component = parse_function(latex_to_text(text), (X, Y, Z))\r
    except InputError as error:\r
        raise InputError(f"{name}: {error}") from error\r
    if Z not in variables and component.has(Z):\r
        raise InputError("The curve is in the plane (no z(t)), so F can use only x and y.")\r
    only_variables(component, variables, name)\r
    return component\r
\r
\r
def parse_problem(request):\r
    """The curve r(t), its interval, the variables, and the integrand: f for\r
    ∫ f ds, or the components of F for ∫ F · dr."""\r
    kind = request.get("lineKind")\r
    if kind not in ("scalar", "vector"):\r
        raise InputError("Choose a line integral of a function, ∫ f ds, or of a vector field, ∫ F · dr.")\r
    z_text = request.get("zExpression")\r
    space = isinstance(z_text, str) and z_text.strip() != ""\r
    keys = (("xExpression", "x(t)"), ("yExpression", "y(t)")) + ((("zExpression", "z(t)"),) if space else ())\r
    position = sympy.Matrix([parse_curve_function(request.get(key), name, T) for key, name in keys])\r
    interval = parse_interval(request.get("lower"), request.get("upper"), T)\r
    variables = (X, Y, Z) if space else (X, Y)\r
    if kind == "scalar":\r
        text = request.get("expression")\r
        if request.get("format") == "latex" and isinstance(text, str):\r
            text = latex_to_text(text)\r
        if not isinstance(text, str) or text.strip() == "":\r
            raise InputError("Enter the function f to integrate along the curve.")\r
        integrand = parse_function(text, (X, Y, Z))\r
        if not space and integrand.has(Z):\r
            raise InputError("The curve is in the plane (no z(t)), so f can use only x and y.")\r
        only_variables(integrand, variables, "f")\r
    else:\r
        texts = list(request.get("fieldLatex") or [])\r
        texts += [""] * (len(variables) - len(texts))\r
        names = ("P", "Q", "R")\r
        if not space and len(texts) > 2 and isinstance(texts[2], str) and texts[2].strip():\r
            raise InputError("The curve is in the plane (no z(t)), so F has only two components, P and Q.")\r
        integrand = sympy.Matrix(\r
            [parse_component(texts[index], names[index], variables) for index in range(len(variables))]\r
        )\r
    return kind, position, interval, variables, integrand\r
\r
\r
def along_curve(expression, variables, position):\r
    return expression.subs(dict(zip(variables, position)), simultaneous=True)\r
\r
\r
def defined_everywhere(expression):\r
    """Whether the expression is built only from functions defined and smooth\r
    at every point: polynomials, e^x, sin, cos, sinh, cosh."""\r
    for node in sympy.preorder_traversal(expression):\r
        if isinstance(node, sympy.Pow) and node.base.free_symbols:\r
            if not (node.exp.is_Integer and node.exp >= 0):\r
                return False\r
        elif isinstance(node, sympy.Function) and not isinstance(node, EVERYWHERE):\r
            return False\r
    return True\r
\r
\r
def trig_arguments(expression):\r
    return {\r
        node.args[0]\r
        for node in sympy.preorder_traversal(expression)\r
        if isinstance(node, sympy.functions.elementary.trigonometric.TrigonometricFunction)\r
    }\r
\r
\r
def gentle(expression):\r
    """Simplified, unless that brings in new angles: sin²t + cos²t becomes 1,\r
    but -sin t cos t stays as it is instead of becoming -sin(2t)/2."""\r
    simpler = tidy(expression)\r
    if trig_arguments(simpler) <= trig_arguments(expression) and sympy.count_ops(simpler) <= sympy.count_ops(\r
        expression\r
    ):\r
        return simpler\r
    return expression\r
\r
\r
def fraction_form(expression):\r
    """A derivative over one denominator, factored, so two equal ones look equal."""\r
    numerator, denominator = sympy.fraction(sympy.together(expression))\r
    return sympy.expand(numerator) / sympy.factor(denominator)\r
\r
\r
def curl(field, variables):\r
    if len(variables) == 2:\r
        P, Q = field\r
        return [sympy.simplify(sympy.diff(Q, X) - sympy.diff(P, Y))]\r
    P, Q, R = field\r
    return [\r
        sympy.simplify(sympy.diff(R, Y) - sympy.diff(Q, Z)),\r
        sympy.simplify(sympy.diff(P, Z) - sympy.diff(R, X)),\r
        sympy.simplify(sympy.diff(Q, X) - sympy.diff(P, Y)),\r
    ]\r
\r
\r
def conservative_test(field, variables):\r
    """Whether F is conservative everywhere, and the step that shows the test."""\r
    everywhere = all(defined_everywhere(component) for component in field)\r
    differences = curl(field, variables)\r
    zero = all(difference == 0 for difference in differences)\r
    if len(variables) == 2:\r
        P, Q = field\r
        math = [\r
            rf"\\frac{{\\partial P}}{{\\partial y}} = {to_latex(fraction_form(sympy.diff(P, Y)))}, \\quad "\r
            rf"\\frac{{\\partial Q}}{{\\partial x}} = {to_latex(fraction_form(sympy.diff(Q, X)))}"\r
        ]\r
        test = r"$\\frac{\\partial Q}{\\partial x} = \\frac{\\partial P}{\\partial y}$"\r
    else:\r
        math = [rf"\\nabla \\times \\mathbf{{F}} = {vector_latex(differences)}"]\r
        test = r"$\\nabla \\times \\mathbf{F} = \\mathbf{0}$ (the curl)"\r
    if zero and everywhere:\r
        verdict = (\r
            rf"{test} holds, and $\\mathbf{{F}}$ is defined everywhere, so $\\mathbf{{F}}$ is "\r
            r"conservative: $\\mathbf{F} = \\nabla f$ for a potential function $f$."\r
        )\r
    elif zero:\r
        verdict = (\r
            rf"{test} holds, but $\\mathbf{{F}}$ isn't defined everywhere, so the test doesn't "\r
            r"prove it conservative (it may circle a point where it is undefined). Integrate directly."\r
        )\r
    else:\r
        verdict = (\r
            rf"A conservative field has {test}. That fails here, so $\\mathbf{{F}}$ isn't "\r
            r"conservative and the integral may depend on the path: integrate along this one."\r
        )\r
    step = make_step("Test for a conservative field", verdict, math)\r
    return zero and everywhere, step\r
\r
\r
def potential_function(field, variables):\r
    """f with ∇f = F, found one variable at a time: the steps and f, or None.\r
    What integrating in x leaves undetermined is a function g of the other\r
    variables; matching the y-component finds g up to a function h of z."""\r
    names = [to_latex(variable) for variable in variables]\r
    component_names = ("P", "Q", "R")\r
    potential = sympy.integrate(field[0], variables[0])\r
    if potential.has(sympy.Integral):\r
        return None\r
    steps = [\r
        make_step(\r
            f"Integrate P with respect to {names[0]}",\r
            rf"$f_{names[0]} = P$, so $f$ is an antiderivative of $P$ in \${names[0]}$, plus anything "\r
            rf"that doesn't depend on \${names[0]}$: a function \${unknown_function('g', names[1:])}$.",\r
            [\r
                rf"f = \\int {grouped(field[0])} \\, d{names[0]} = {to_latex(potential)} + "\r
                rf"{unknown_function('g', names[1:])}"\r
            ],\r
        )\r
    ]\r
    for index in range(1, len(variables)):\r
        variable, name = variables[index], names[index]\r
        letter = "gh"[index - 1]\r
        unknown = unknown_function(letter, names[index:])\r
        derivative = rf"{letter}'({name})" if index == len(variables) - 1 else rf"{letter}_{name}"\r
        needed = sympy.simplify(field[index] - sympy.diff(potential, variable))\r
        if needed.free_symbols & set(variables[:index]):\r
            return None\r
        added = sympy.integrate(needed, variable)\r
        if added.has(sympy.Integral):\r
            return None\r
        later = names[index + 1 :]\r
        remainder = rf" + {unknown_function('h', later)}" if later else ""\r
        known = sympy.diff(potential, variable)\r
        steps.append(\r
            make_step(\r
                f"Match the {name}-component",\r
                rf"Differentiate $f$ with respect to \${name}$ and set it equal to "\r
                rf"\${component_names[index]}$. What is left over is the derivative of \${unknown}$; "\r
                r"integrate it.",\r
                [\r
                    separate(\r
                        rf"f_{name} = {to_latex(known) + ' + ' if known != 0 else ''}{derivative} = "\r
                        rf"{to_latex(field[index])} \\quad\\Longrightarrow\\quad {derivative} = {to_latex(needed)}",\r
                        rf"{unknown} = {to_latex(added)}{remainder}",\r
                    )\r
                ],\r
            )\r
        )\r
        potential = sympy.expand(potential + added)\r
    if any(sympy.simplify(sympy.diff(potential, v) - c) != 0 for v, c in zip(variables, field)):\r
        return None\r
    steps.append(\r
        make_step(\r
            "Potential function",\r
            r"Any constant could be added; $0$ is simplest. Check: $\\nabla f = \\mathbf{F}$.",\r
            [rf"f({', '.join(names)}) = {to_latex(potential)}"],\r
        )\r
    )\r
    return potential, steps\r
\r
\r
def unknown_function(letter, names):\r
    return rf"{letter}({', '.join(names)})"\r
\r
\r
def grouped(expression):\r
    """An integrand in parentheses when it is a sum, as in ∫ (2xy + 3) dx."""\r
    text = to_latex(expression)\r
    return rf"\\left({text}\\right)" if expression.is_Add else text\r
\r
\r
def is_transcendental(expression):\r
    """A function of t other than a polynomial's pieces: sin t, e^t, √t."""\r
    return expression.has(T) and (\r
        isinstance(expression, sympy.Function) or (isinstance(expression, sympy.Pow) and not expression.exp.is_Integer)\r
    )\r
\r
\r
def has_nested_functions(expression):\r
    """Whether a function is applied to something transcendental, as in\r
    e^{sin(3 cos t)} or √(81 sin⁴t + 1). SymPy's general algorithms almost\r
    never find an antiderivative for these, and spent 44 seconds failing on\r
    Stewart's e^{sin x} and √(y⁴ + 1) around a circle; the textbook rules\r
    still get their (quick) try, which handles e^{sin t} cos t."""\r
    for node in sympy.preorder_traversal(expression):\r
        if not is_transcendental(node):\r
            continue\r
        inside = node.args[0] if isinstance(node, sympy.Function) else node.base\r
        if any(is_transcendental(part) for part in sympy.preorder_traversal(inside)):\r
            return True\r
    return False\r
\r
\r
def integrate_along(integrand, interval):\r
    """∫ integrand dt over the interval: the step's math and substeps, the exact\r
    value (None if only numerical), and the numerical value."""\r
    low, high = interval\r
    as_numeric = numeric_function(integrand, (T,))\r
    numeric = numerical_integral(as_numeric, [low, high])\r
    if sympy.count_ops(integrand) <= EXACT_LIMIT:\r
        try:\r
            general = not has_nested_functions(integrand)\r
            step, value = integrate_piece(integrand, T, low, high, general=general)\r
            # A hypergeometric "exact" answer tells a student less than a decimal.\r
            if not value.has(sympy.hyper, sympy.meijerg):\r
                return [step], value, numeric\r
        except InputError:\r
            pass\r
    if numeric is None:\r
        raise InputError("The line integral couldn't be computed, even numerically.")\r
    note = make_step(\r
        "Numerical integration",\r
        "No antiderivative was found with the textbook rules, so the integral was computed numerically.",\r
        [],\r
    )\r
    return [note], None, numeric\r
\r
\r
def independent_integrand(kind, integrand, variables, position):\r
    """The integrand in t, evaluated straight from the typed f or F and the\r
    curve's derivatives, without the simplified formula the steps use."""\r
    point = [numeric_function(component, (T,)) for component in position]\r
    velocity = [numeric_function(sympy.diff(component, T), (T,)) for component in position]\r
    if kind == "scalar":\r
        f = numeric_function(integrand, variables)\r
        return lambda t: f(*(c(t) for c in point)) * mpmath.sqrt(sum(v(t) ** 2 for v in velocity))\r
    components = [numeric_function(component, variables) for component in integrand]\r
    return lambda t: sum(\r
        component(*(c(t) for c in point)) * v(t) for component, v in zip(components, velocity)\r
    )\r
\r
\r
def value_check(kind, integrand, variables, position, interval, exact, numeric_shown):\r
    as_numeric = independent_integrand(kind, integrand, variables, position)\r
    numeric = numerical_integral(as_numeric, list(interval))\r
    if exact is None:\r
        return numerical_cross_check(as_numeric, list(interval), numeric, numeric_shown) if numeric is not None else {\r
            "status": "unchecked",\r
            "detail": "The integral couldn't be checked numerically.",\r
        }\r
    if numeric is None:\r
        return {"status": "unchecked", "detail": "The integral couldn't be checked numerically."}\r
    with mpmath.workdps(CHECK_DIGITS):\r
        expected = mpmath.mpf(str(sympy.N(exact, CHECK_DIGITS)))\r
        shown = mpmath.nstr(numeric, 10).removesuffix(".0")\r
        if abs(numeric - expected) <= CHECK_TOLERANCE * max(1, abs(expected)):\r
            return {\r
                "status": "verified",\r
                "detail": f"Integrating numerically along the curve, straight from the typed "\r
                f"{'function' if kind == 'scalar' else 'field'} and curve, gives \${shown}$, matching the exact answer.",\r
            }\r
    return {\r
        "status": "failed",\r
        "detail": f"Integrating numerically along the curve gives \${shown}$, which doesn't match. "\r
        "Treat this answer with caution.",\r
    }\r
\r
\r
def solve_line_integral(kind, position, interval, variables, integrand):\r
    """The steps, the value (exact, or None), its numerical value, and for a\r
    conservative field the potential function."""\r
    low, high = interval\r
    velocity = position.diff(T)\r
    steps = [\r
        make_step(\r
            "Velocity",\r
            r"Differentiate each component of $\\mathbf{r}(t)$.",\r
            [rf"\\mathbf{{r}}'(t) = {vector_latex(velocity)}"],\r
        )\r
    ]\r
    bounds = rf"_{{{to_latex(low)}}}^{{{to_latex(high)}}}"\r
    potential = None\r
    if kind == "vector":\r
        is_conservative, test_step = conservative_test(integrand, variables)\r
        steps.append(test_step)\r
        found = potential_function(integrand, variables) if is_conservative else None\r
        if found is not None:\r
            potential, potential_steps = found\r
            steps.extend(potential_steps)\r
            start = sympy.simplify(along_curve(potential, variables, position.subs(T, low)))\r
            end = sympy.simplify(along_curve(potential, variables, position.subs(T, high)))\r
            value = sympy.simplify(end - start)\r
            start_point = position.subs(T, low).applyfunc(sympy.simplify)\r
            end_point = position.subs(T, high).applyfunc(sympy.simplify)\r
            steps.append(\r
                make_step(\r
                    "Fundamental theorem for line integrals",\r
                    r"For $\\mathbf{F} = \\nabla f$, $\\int_C \\nabla f \\cdot d\\mathbf{r} = "\r
                    r"f(\\mathbf{r}(b)) - f(\\mathbf{r}(a))$: only the ends of the curve matter. "\r
                    rf"It starts at $\\mathbf{{r}}({to_latex(low)}) = {vector_latex(start_point)}$ and ends at "\r
                    rf"$\\mathbf{{r}}({to_latex(high)}) = {vector_latex(end_point)}$.",\r
                    [\r
                        r"\\int_C \\mathbf{F} \\cdot d\\mathbf{r}",\r
                        rf"f{point_text(end_point)} - f{point_text(start_point)}",\r
                        rf"{to_latex(end)} - {parenthesized(start)}",\r
                        latex_value(value),\r
                    ],\r
                )\r
            )\r
            numeric = numerical_integral(\r
                independent_integrand(kind, integrand, variables, position), [low, high]\r
            )\r
            return {"steps": steps, "value": value, "numeric": numeric, "potential": potential}\r
        on_curve = along_curve(integrand, variables, position).applyfunc(gentle)\r
        product = gentle(sympy.expand(on_curve.dot(velocity)))\r
        steps.append(\r
            make_step(\r
                "Field along the curve",\r
                r"Put $x(t)$, $y(t)$" + (r", $z(t)$" if len(variables) == 3 else "") + r" into $\\mathbf{F}$.",\r
                [rf"\\mathbf{{F}}(\\mathbf{{r}}(t)) = {vector_latex(on_curve)}"],\r
            )\r
        )\r
        steps.append(\r
            make_step(\r
                "Dot product with the velocity",\r
                r"$\\mathbf{F} \\cdot d\\mathbf{r} = \\mathbf{F}(\\mathbf{r}(t)) \\cdot \\mathbf{r}'(t)\\,dt$: "\r
                r"the part of the field along the motion, times the distance moved.",\r
                [rf"{vector_latex(on_curve)} \\cdot {vector_latex(velocity)}", to_latex(product)],\r
            )\r
        )\r
        formula = rf"\\int_C \\mathbf{{F}} \\cdot d\\mathbf{{r}} = \\int{bounds} \\mathbf{{F}}(\\mathbf{{r}}(t)) \\cdot \\mathbf{{r}}'(t)\\, dt"\r
    else:\r
        speed = tidy(magnitude(velocity))\r
        on_curve = gentle(along_curve(integrand, variables, position))\r
        product = gentle(on_curve * speed)\r
        steps.append(\r
            make_step(\r
                "Speed",\r
                r"$ds = |\\mathbf{r}'(t)|\\,dt$: over a short time $dt$ the point moves a distance "\r
                r"$|\\mathbf{r}'(t)|\\,dt$.",\r
                [rf"|\\mathbf{{r}}'(t)| = \\sqrt{{{to_latex(sympy.expand(velocity.dot(velocity)))}}}", to_latex(speed)],\r
            )\r
        )\r
        steps.append(\r
            make_step(\r
                "Function along the curve",\r
                r"Put $x(t)$, $y(t)$" + (r", $z(t)$" if len(variables) == 3 else "") + r" into $f$.",\r
                [rf"f(\\mathbf{{r}}(t)) = {to_latex(on_curve)}"],\r
            )\r
        )\r
        formula = rf"\\int_C f\\, ds = \\int{bounds} f(\\mathbf{{r}}(t))\\, |\\mathbf{{r}}'(t)|\\, dt"\r
    report("Integrating along the curve…")\r
    substeps, value, numeric = integrate_along(product, interval)\r
    math = [formula, to_latex(sympy.Integral(product, (T, low, high)))]\r
    math.append(latex_value(value) if value is not None else rf"\\approx {mpmath.nstr(numeric, 10)}")\r
    steps.append(\r
        make_step(\r
            "Integrate",\r
            r"The line integral is now an ordinary integral in $t$ from $a$ to $b$.",\r
            math,\r
            substeps,\r
        )\r
    )\r
    return {"steps": steps, "value": value, "numeric": numeric, "potential": potential}\r
\r
\r
def point_text(point):\r
    return rf"\\left({', '.join(to_latex(value) for value in point)}\\right)"\r
\r
\r
def parenthesized(value):\r
    text = to_latex(value)\r
    return rf"\\left({text}\\right)" if value.could_extract_minus_sign() or value.is_Add else text\r
\r
\r
def field_arrows(field, variables, xs, ys):\r
    """F at a grid of points over the curve's box, for drawing arrows."""\r
    as_float = [sympy.lambdify(variables, component, modules="math") for component in field]\r
    low_x, high_x, low_y, high_y = min(xs), max(xs), min(ys), max(ys)\r
    pad = 0.15 * max(high_x - low_x, high_y - low_y, 1)\r
    low_x, high_x, low_y, high_y = low_x - pad, high_x + pad, low_y - pad, high_y + pad\r
    arrows = []\r
    for i in range(ARROW_GRID):\r
        for j in range(ARROW_GRID):\r
            x = low_x + (high_x - low_x) * i / (ARROW_GRID - 1)\r
            y = low_y + (high_y - low_y) * j / (ARROW_GRID - 1)\r
            try:\r
                u, v = (float(component(x, y)) for component in as_float)\r
            except (ValueError, ZeroDivisionError, OverflowError, TypeError):\r
                continue\r
            if math.isfinite(u) and math.isfinite(v):\r
                arrows.append([round(x, 6), round(y, 6), round(u, 6), round(v, 6)])\r
    return arrows\r
\r
\r
def curve_samples(position, interval, count):\r
    low, high = (float(sympy.N(bound)) for bound in interval)\r
    functions = [sympy.lambdify(T, component, modules="math") for component in position]\r
    ts = [low + (high - low) * index / (count - 1) for index in range(count)]\r
    return ts, [[round(float(function(t)), 6) for t in ts] for function in functions]\r
\r
\r
def line_graph(kind, position, interval, variables, integrand):\r
    _, coordinates = curve_samples(position, interval, GRAPH_POINTS)\r
    graph = {"curve": coordinates, "arrows": None}\r
    if kind == "vector" and len(variables) == 2:\r
        graph["arrows"] = field_arrows(integrand, variables, coordinates[0], coordinates[1])\r
    return graph\r
\r
\r
def line_integral(request):\r
    kind, position, interval, variables, integrand = parse_problem(request)\r
    low, high = interval\r
    solved = solve_line_integral(kind, position, interval, variables, integrand)\r
    value, numeric = solved["value"], solved["numeric"]\r
    shown = latex_value(value) if value is not None else rf"\\approx {mpmath.nstr(numeric, 10)}"\r
    symbol = r"\\int_C \\mathbf{F} \\cdot d\\mathbf{r}" if kind == "vector" else r"\\int_C f\\, ds"\r
    results = [{"label": "Line integral", "latex": f"{symbol} {'=' if value is not None else ''} {shown}"}]\r
    if solved["potential"] is not None:\r
        names = ", ".join(to_latex(variable) for variable in variables)\r
        results.append({"label": "Potential function", "latex": rf"f({names}) = {to_latex(solved['potential'])}"})\r
    report("Checking the answer numerically…")\r
    check = value_check(\r
        kind, integrand, variables, position, interval, value, mpmath.nstr(numeric, 10) if numeric is not None else ""\r
    )\r
    curve = rf"\\mathbf{{r}}(t) = {vector_latex(position)}, \\quad {to_latex(low)} \\le t \\le {to_latex(high)}"\r
    given = (\r
        rf"\\mathbf{{F}} = {vector_latex(integrand)}" if kind == "vector" else rf"f = {to_latex(integrand)}"\r
    )\r
    return {\r
        "ok": True,\r
        "operation": "line",\r
        "kind": kind,\r
        "problemLatex": rf"{symbol}, \\quad {given}, \\quad {curve}",\r
        "results": results,\r
        "checks": [{"label": "Line integral", "check": check}],\r
        "steps": solved["steps"],\r
        "graph": line_graph(kind, position, interval, variables, integrand),\r
    }\r
\r
\r
def simpson(function, low, high, pieces):\r
    width = (high - low) / pieces\r
    total = function(low) + function(high)\r
    for index in range(1, pieces):\r
        total += (4 if index % 2 else 2) * function(low + index * width)\r
    return total * width / 3\r
\r
\r
def line_trace(request):\r
    """The lesson picture, for F in the plane: field arrows, the curve, and at\r
    each of TRACE_STEPS + 1 times the point, F, r', and the integral so far\r
    (and f(r(t)) - f(r(a)) when F has a potential f)."""\r
    request = {**request, "lineKind": "vector"}\r
    kind, position, interval, variables, field = parse_problem(request)\r
    if len(variables) != 2:\r
        raise InputError("The picture is for curves in the plane.")\r
    velocity = position.diff(T)\r
    as_float = [sympy.lambdify(T, expression, modules="math") for expression in (*position, *velocity)]\r
    field_float = [sympy.lambdify(variables, component, modules="math") for component in field]\r
\r
    def integrand(t):\r
        x, y, dx, dy = (function(t) for function in as_float)\r
        return field_float[0](x, y) * dx + field_float[1](x, y) * dy\r
\r
    potential = None\r
    is_conservative, _ = conservative_test(field, variables)\r
    if is_conservative:\r
        found = potential_function(field, variables)\r
        if found is not None:\r
            potential = sympy.lambdify(variables, found[0], modules="math")\r
    ts, _ = curve_samples(position, interval, TRACE_STEPS + 1)\r
    samples, total = [], 0.0\r
    for index, t in enumerate(ts):\r
        if index > 0:\r
            total += simpson(integrand, ts[index - 1], t, SIMPSON_PIECES)\r
        x, y, dx, dy = (function(t) for function in as_float)\r
        sample = {\r
            "t": round(t, 6),\r
            "point": [round(x, 6), round(y, 6)],\r
            "field": [round(f(x, y), 6) for f in field_float],\r
            "velocity": [round(dx, 6), round(dy, 6)],\r
            "integral": round(total, 6),\r
            "potential": None,\r
        }\r
        if potential is not None:\r
            start = position.subs(T, interval[0])\r
            sample["potential"] = round(potential(x, y) - potential(*(float(sympy.N(c)) for c in start)), 6)\r
        samples.append(sample)\r
    _, (cx, cy) = curve_samples(position, interval, GRAPH_POINTS)\r
    return {\r
        "ok": True,\r
        "operation": "lineTrace",\r
        "curve": {"x": cx, "y": cy},\r
        "arrows": field_arrows(field, variables, cx, cy),\r
        "samples": samples,\r
        "conservative": potential is not None,\r
    }\r
`,"./python/mathlab/multivariable.py":`"""Functions of two variables: partial derivatives, the gradient, and surface samples."""\r
\r
import math\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.checks import check_partial_derivative, check_with_constants, numeric_function, plot_value\r
from mathlab.derivative_steps import Differentiation, derivative_with_steps\r
from mathlab.expressions import X, Y, InputError, to_latex\r
\r
VARIABLES = (X, Y)\r
MAX_POINT_COORDINATE = 1_000_000\r
\r
# The surface is drawn on a square centered at the chosen point. Half-widths\r
# are tried largest first: a steep function like e^(xy) gets a smaller square,\r
# so huge values far away don't flatten the surface near the point.\r
SURFACE_HALF_WIDTHS = (3.0, 1.5, 0.75)\r
SURFACE_POINT_COUNT = 41\r
# A square is used when its values spread at most this many times as much as\r
# the values in its middle third.\r
MAX_SPREAD_RATIO = 20\r
\r
\r
def is_number(value):\r
    # JSON true/false arrive as bools, which Python also counts as ints.\r
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)\r
\r
\r
def parse_point(raw):\r
    """Read the point (a, b) as exact numbers, so 0.5 becomes 1/2."""\r
    if not (isinstance(raw, list) and len(raw) == 2 and all(is_number(value) for value in raw)):\r
        raise InputError("Enter the point as two numbers, x and y.")\r
    if any(abs(value) > MAX_POINT_COORDINATE for value in raw):\r
        raise InputError(f"Keep the point's coordinates between -{MAX_POINT_COORDINATE:,} and {MAX_POINT_COORDINATE:,}.")\r
    return tuple(sympy.Rational(str(value)) for value in raw)\r
\r
\r
def exact_real(expression):\r
    """Return (exact value, float) for a number like 4 + 2 cos(2), or None if it\r
    is undefined, infinite, or not real."""\r
    value = sympy.simplify(expression)\r
    if value.has(sympy.zoo, sympy.nan, sympy.oo, -sympy.oo):\r
        return None\r
    try:\r
        number = complex(value.evalf())\r
    except TypeError:  # Something symbolic remained, so there is no number.\r
        return None\r
    if not math.isfinite(number.real) or abs(number.imag) > 1e-12 * max(1, abs(number.real)):\r
        return None\r
    return value, number.real\r
\r
\r
def decimal(number):\r
    return f"{number:.4g}"\r
\r
\r
def point_latex(point):\r
    return rf"\\left({to_latex(point[0])}, {to_latex(point[1])}\\right)"\r
\r
\r
def partial_derivative(function, variable):\r
    d = Differentiation(variable, partial=True)\r
    derivative, steps, steps_note = derivative_with_steps(function, d, VARIABLES)\r
    return derivative, {\r
        "variable": d.name,\r
        "equationLatex": rf"f_{{{d.name}}} = {d.of(function)} = {to_latex(derivative)}",\r
        "resultText": str(derivative),\r
        "check": check_with_constants(\r
            lambda f, result: check_partial_derivative(f, result, variable),\r
            function,\r
            derivative,\r
            VARIABLES,\r
        ),\r
        "steps": steps,\r
        "stepsNote": steps_note,\r
    }\r
\r
\r
def gradient_with_constants(partials, substitutions, at):\r
    """The gradient when f has constants like a: exact, with no decimals."""\r
    exact = [sympy.simplify(partial.subs(substitutions)) for partial in partials]\r
    vector = rf"\\left\\langle {to_latex(exact[0])},\\ {to_latex(exact[1])} \\right\\rangle"\r
    length = sympy.simplify(sympy.sqrt(exact[0] ** 2 + exact[1] ** 2))\r
    return {\r
        "ok": True,\r
        "latex": rf"\\nabla f{at} = {vector}",\r
        "lengthLatex": rf"\\left\\lVert \\nabla f{at} \\right\\rVert = {to_latex(length)}",\r
        "vector": None,\r
    }\r
\r
\r
def gradient_at(function, partials, point):\r
    substitutions = dict(zip(VARIABLES, point))\r
    at = point_latex(point)\r
    if function.free_symbols - set(VARIABLES):\r
        return gradient_with_constants(partials, substitutions, at)\r
    components = [exact_real(partial.subs(substitutions)) for partial in partials]\r
    if exact_real(function.subs(substitutions)) is None or None in components:\r
        return {\r
            "ok": False,\r
            "detail": f"f or one of its partial derivatives isn't defined at \${at}$, "\r
            "so the gradient doesn't exist there. Try another point.",\r
        }\r
    exact = [value for value, _ in components]\r
    numbers = [number for _, number in components]\r
    vector = rf"\\left\\langle {to_latex(exact[0])},\\ {to_latex(exact[1])} \\right\\rangle"\r
    gradient = rf"\\nabla f{at} = {vector}"\r
    if not all(value.is_Rational for value in exact):\r
        gradient += rf" \\approx \\left\\langle {decimal(numbers[0])},\\ {decimal(numbers[1])} \\right\\rangle"\r
    length = sympy.sqrt(exact[0] ** 2 + exact[1] ** 2)\r
    length_latex = rf"\\left\\lVert \\nabla f{at} \\right\\rVert = {to_latex(length)}"\r
    if not length.is_Rational:\r
        length_latex += rf" \\approx {decimal(math.hypot(*numbers))}"\r
    return {"ok": True, "latex": gradient, "lengthLatex": length_latex, "vector": numbers}\r
\r
\r
def spread(values):\r
    """How far apart the values are, ignoring the top and bottom 2%."""\r
    finite = sorted(value for value in values if value is not None)\r
    if len(finite) < 2:\r
        return 0.0\r
    last = len(finite) - 1\r
    return finite[int(0.98 * last)] - finite[int(0.02 * last)]\r
\r
\r
def sample_square(as_numeric, center, half_width):\r
    xs, ys = (\r
        [\r
            round(float(middle) - half_width + 2 * half_width * index / (SURFACE_POINT_COUNT - 1), 6)\r
            for index in range(SURFACE_POINT_COUNT)\r
        ]\r
        for middle in center\r
    )\r
    # Plotly's surface takes rows of z values, one row for each y.\r
    z = [[plot_value(lambda: as_numeric(mpmath.mpf(x), mpmath.mpf(y))) for x in xs] for y in ys]\r
    return xs, ys, z\r
\r
\r
def sample_surface(function, center):\r
    as_numeric = numeric_function(function, VARIABLES)\r
    middle = slice(SURFACE_POINT_COUNT // 3, 2 * SURFACE_POINT_COUNT // 3 + 1)\r
    for half_width in SURFACE_HALF_WIDTHS:\r
        xs, ys, z = sample_square(as_numeric, center, half_width)\r
        all_values = [value for row in z for value in row]\r
        middle_values = [value for row in z[middle] for value in row[middle]]\r
        if spread(all_values) <= MAX_SPREAD_RATIO * max(spread(middle_values), 1e-9):\r
            break\r
    value_at_point = exact_real(function.subs(dict(zip(VARIABLES, center))))\r
    return {\r
        "x": xs,\r
        "y": ys,\r
        "z": z,\r
        "point": [float(center[0]), float(center[1]), value_at_point[1] if value_at_point else None],\r
    }\r
\r
\r
# The lesson's slice picture: a fixed square around the point, and tangent\r
# lines reaching this far on each side.\r
SLICE_HALF_WIDTH = 2.0\r
TANGENT_REACH = 1.0\r
\r
\r
def curve_points(as_numeric, xs, ys):\r
    return {\r
        "x": xs,\r
        "y": ys,\r
        "z": [plot_value(lambda: as_numeric(mpmath.mpf(x), mpmath.mpf(y))) for x, y in zip(xs, ys)],\r
    }\r
\r
\r
def slices(function, point):\r
    """The surface near (a, b), its slices along y = b and x = a, and their\r
    tangent lines, whose slopes are f_x(a, b) and f_y(a, b)."""\r
    if function.free_symbols - set(VARIABLES):\r
        raise InputError("The picture needs numbers, so use only x and y here.")\r
    a, b = point\r
    as_numeric = numeric_function(function, VARIABLES)\r
    xs, ys, z = sample_square(as_numeric, point, SLICE_HALF_WIDTH)\r
    substitutions = {X: a, Y: b}\r
    height = exact_real(function.subs(substitutions))\r
    slopes = [exact_real(sympy.diff(function, variable).subs(substitutions)) for variable in VARIABLES]\r
    if height is None or None in slopes:\r
        raise InputError("f or one of its partial derivatives isn't defined at that point. Move the point.")\r
    z0 = height[1]\r
    slope_x, slope_y = (slope[1] for slope in slopes)\r
    a_value, b_value = float(a), float(b)\r
    reach = TANGENT_REACH\r
    return {\r
        "ok": True,\r
        "operation": "slices",\r
        "surface": {"x": xs, "y": ys, "z": z, "point": [a_value, b_value, z0]},\r
        "xSlice": curve_points(as_numeric, xs, [b_value] * len(xs)),\r
        "ySlice": curve_points(as_numeric, [a_value] * len(ys), ys),\r
        "xTangent": {\r
            "x": [a_value - reach, a_value + reach],\r
            "y": [b_value, b_value],\r
            "z": [z0 - reach * slope_x, z0 + reach * slope_x],\r
        },\r
        "yTangent": {\r
            "x": [a_value, a_value],\r
            "y": [b_value - reach, b_value + reach],\r
            "z": [z0 - reach * slope_y, z0 + reach * slope_y],\r
        },\r
        "values": {"f": z0, "fx": slope_x, "fy": slope_y},\r
    }\r
\r
\r
def partial_derivatives(function, point):\r
    results = [partial_derivative(function, variable) for variable in VARIABLES]\r
    partials = [derivative for derivative, _ in results]\r
    constants = sorted(function.free_symbols - set(VARIABLES), key=str)\r
    return {\r
        "ok": True,\r
        "operation": "partial",\r
        "functionLatex": rf"f(x, y) = {to_latex(function)}",\r
        "constants": [to_latex(constant) for constant in constants],\r
        "partials": [details for _, details in results],\r
        "gradient": gradient_at(function, partials, point),\r
        # With constants like a there is no single surface to draw.\r
        "surface": None if constants else sample_surface(function, point),\r
    }\r
`,"./python/mathlab/numerical.py":`"""Numerical answers for integrals with no formula: when SymPy finds no\r
antiderivative made of standard functions (like 1/arctan x, which has none),\r
the value is still a number, computed here and confirmed by a second method."""\r
\r
import functools\r
import math\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.antiderivatives import NoAntiderivative, find_antiderivative\r
from mathlab.checks import numeric_function\r
from mathlab.expressions import InputError, to_latex\r
from mathlab.progress import report\r
from mathlab.region import real_number\r
from mathlab.steps import make_step\r
\r
# Working digits for one-variable integrals, and how closely two methods must\r
# agree before the value is shown.\r
WORKING_DIGITS = 20\r
AGREEMENT = mpmath.mpf("1e-8")\r
SHOWN_DIGITS = 7\r
\r
COULD_NOT_AGREE = (\r
    "This integral has no formula in standard functions, and two numerical methods didn't agree on "\r
    "its value closely enough to give one. It may diverge, or its function may blow up too sharply."\r
)\r
\r
\r
def shown(value):\r
    return mpmath.nstr(value, SHOWN_DIGITS).removesuffix(".0")\r
\r
\r
def pieces_without_formula(function, variable):\r
    """The terms of a sum that have no antiderivative SymPy can find, so the\r
    step can name the piece to blame; the whole function if it isn't a sum or\r
    no single term is to blame."""\r
    if not function.is_Add:\r
        return [function]\r
    pieces = []\r
    for term in function.args:\r
        try:\r
            find_antiderivative(term, variable)\r
        except NoAntiderivative:\r
            pieces.append(term)\r
    return pieces or [function]\r
\r
\r
def no_formula_step(function, variable):\r
    report("Finding which part has no formula…")\r
    pieces = " and ".join(f"\${to_latex(piece)}$" for piece in pieces_without_formula(function, variable))\r
    return make_step(\r
        "Numerical integration",\r
        rf"SymPy found no antiderivative of {pieces} with respect to \${to_latex(variable)}$ made of "\r
        r"standard functions (some functions, like $1/\\arctan x$, have none), so the integral was "\r
        "computed numerically instead.",\r
        [],\r
    )\r
\r
\r
def numerical_answer_check(value, second_method):\r
    return {\r
        "status": "numerical",\r
        "detail": f"There is no formula, so the value was computed numerically: {second_method} "\r
        f"agrees on \${shown(value)}$.",\r
    }\r
\r
\r
def one_variable_value(function, variable, cuts):\r
    """∫ function over [cuts[0], cuts[-1]], split at the cuts, by tanh-sinh\r
    quadrature, confirmed by Gauss-Legendre quadrature, which places and weighs\r
    its points differently. Raises InputError when they disagree."""\r
    as_numeric = numeric_function(function, (variable,))\r
\r
    def integrand(point):\r
        return real_number(as_numeric(point))\r
\r
    with mpmath.workdps(WORKING_DIGITS):\r
        points = [mpmath.mpf(str(sympy.N(cut, WORKING_DIGITS))) if cut.is_finite else\r
                  (mpmath.inf if cut == sympy.oo else -mpmath.inf) for cut in cuts]\r
        values = []\r
        for method in ("tanh-sinh", "gauss-legendre"):\r
            try:\r
                value = mpmath.quad(integrand, points, method=method)\r
            except Exception:  # Numerical integration fails in many ways; all mean "no value".\r
                raise InputError(COULD_NOT_AGREE) from None\r
            if isinstance(value, mpmath.mpc) or not mpmath.isfinite(value):\r
                raise InputError(COULD_NOT_AGREE)\r
            values.append(value)\r
        first, second = values\r
        if abs(first - second) > AGREEMENT * max(1, abs(first)):\r
            raise InputError(COULD_NOT_AGREE)\r
    return first\r
\r
\r
# Iterated integrals in two or three variables use tanh-sinh quadrature in\r
# ordinary floating point: mpmath's high-precision numbers make each of the\r
# hundreds of thousands of evaluations far slower. The answer at one level is\r
# confirmed at the next, which uses twice as many points in every variable.\r
COARSE_LEVEL = 3\r
FINE_LEVEL = 4\r
ITERATED_AGREEMENT = 1e-6\r
# Points farther out than this, in tanh-sinh's own variable, have weights too\r
# small to change a floating point sum.\r
REACH = 3.2\r
\r
\r
@functools.cache\r
def tanh_sinh_rule(level):\r
    """Tanh-sinh points on [0, 1] with step 2^-level, as (p, q, weight): the\r
    point's distance from 0 and from 1, each kept exactly, since points crowd\r
    against the ends, where f may blow up."""\r
    step = 2.0**-level\r
    count = int(REACH / step)\r
    rule = []\r
    for k in range(-count, count + 1):\r
        t = k * step\r
        u = 0.5 * math.pi * math.sinh(t)\r
        p = 1 / (1 + math.exp(-2 * u))\r
        q = 1 / (1 + math.exp(2 * u))\r
        weight = step * 0.5 * math.pi * math.cosh(t) / (2 * math.cosh(u) ** 2)\r
        rule.append((p, q, weight))\r
    return rule\r
\r
\r
def float_function(expression, variables):\r
    """expression as a Python function of floats, giving nan where it is undefined."""\r
    compiled = sympy.lambdify(variables, expression, modules="math")\r
\r
    def evaluate(*values):\r
        try:\r
            value = compiled(*values)\r
        except (ArithmeticError, ValueError):\r
            return math.nan\r
        return value if isinstance(value, float | int) else math.nan\r
\r
    return evaluate\r
\r
\r
def iterated_float_value(function, variables, bounds, level):\r
    """The iterated integral of function over the region, variables listed\r
    from the innermost out, and bounds[i] the bounds of variables[i], which may\r
    use the variables outside it."""\r
    integrand = float_function(function, variables)\r
    limits = [\r
        tuple(float_function(bound, variables[index + 1 :]) for bound in pair)\r
        for index, pair in enumerate(bounds)\r
    ]\r
    rule = tanh_sinh_rule(level)\r
\r
    def integrate(index, outer):\r
        low, high = (limit(*outer) for limit in limits[index])\r
        width = high - low\r
        # Points crowded against the outer interval's end can round onto it,\r
        # where the inner interval shrinks to nothing and adds nothing.\r
        if width == 0:\r
            return 0.0\r
        total = 0.0\r
        for p, q, weight in rule:\r
            point = low + width * p if p <= 0.5 else high - width * q\r
            values = (point, *outer)\r
            total += weight * (integrand(*values) if index == 0 else integrate(index - 1, values))\r
        return total * width\r
\r
    return integrate(len(variables) - 1, ())\r
\r
\r
def iterated_value(function, variables, bounds):\r
    """The iterated integral, computed at two levels that must agree. Raises\r
    InputError when they don't, or when the function is undefined in the region."""\r
    coarse, fine = (\r
        iterated_float_value(function, variables, bounds, level) for level in (COARSE_LEVEL, FINE_LEVEL)\r
    )\r
    if not (math.isfinite(coarse) and math.isfinite(fine)):\r
        raise InputError(COULD_NOT_AGREE)\r
    if abs(fine - coarse) > ITERATED_AGREEMENT * max(1, abs(fine)):\r
        raise InputError(COULD_NOT_AGREE)\r
    return mpmath.mpf(fine)\r
`,"./python/mathlab/optimize.py":`"""Maximum and minimum values of functions of several variables.\r
\r
Critical points: where ∇f = 0. The second-derivative test classifies a critical\r
point of f(x, y) with D = f_xx f_yy - f_xy²: a local minimum if D > 0 and\r
f_xx > 0, a local maximum if D > 0 and f_xx < 0, a saddle point if D < 0, and\r
no conclusion if D = 0.\r
\r
Lagrange multipliers: the extreme values of f on a constraint g = k are among\r
the points where ∇f = λ∇g (and the points where ∇g = 0). On a closed, bounded\r
curve or surface, like an ellipse or a sphere, f has a largest and a smallest\r
value, so they are the largest and smallest values at those points.\r
"""\r
\r
import math\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.checks import numeric_function\r
from mathlab.derivative_steps import Differentiation, derivative_with_steps\r
from mathlab.directional import gradient_steps, latex_value, number\r
from mathlab.expressions import X, Y, Z, T, InputError, to_latex\r
from mathlab.multivariable import sample_square\r
from mathlab.progress import report\r
from mathlab.steps import make_step, separate\r
from mathlab.tangent import only_variables\r
\r
LAMBDA = sympy.Symbol("lambda", real=True)\r
CHECK_DIGITS = 30\r
CHECK_TOLERANCE = mpmath.mpf("1e-12")\r
# The second-derivative test is checked by comparing f at the point with f at\r
# this many points on a small circle around it.\r
NEIGHBOR_COUNT = 72\r
NEIGHBOR_RADIUS = mpmath.mpf("1e-4")\r
# Newton's method looks for other critical points from a grid of this many\r
# starting points on a side, over a square at least this big.\r
NEWTON_GRID = 13\r
NEWTON_HALF_WIDTH = 4.0\r
NEWTON_STEPS = 100\r
# How many points of an ellipse (in the plane) or an ellipsoid (in space) are\r
# sampled to check the largest and smallest values.\r
CURVE_SAMPLES = 3600\r
SURFACE_SAMPLES = 20000\r
# The Solver's picture: a square around the critical points or candidates.\r
PICTURE_HALF_WIDTH = 2.0\r
CONTOUR_GRID = 81\r
\r
\r
def real_solutions(equations, unknowns, what):\r
    """The real solutions of the equations, as tuples in the order of unknowns,\r
    sorted. Raises InputError when SymPy can't solve them or there are\r
    infinitely many."""\r
    try:\r
        solutions = sympy.solve(equations, unknowns, dict=True)\r
    except (NotImplementedError, ValueError, TypeError) as error:\r
        raise InputError(f"SymPy couldn't solve the equations for the {what} exactly.") from error\r
    found = set()\r
    for solution in solutions:\r
        if any(unknown not in solution for unknown in unknowns):\r
            raise InputError(\r
                f"The equations for the {what} have infinitely many solutions (a whole curve of "\r
                "them), so they can't be listed one by one."\r
            )\r
        values = tuple(sympy.simplify(solution[unknown]) for unknown in unknowns)\r
        if any(value.free_symbols for value in values):\r
            raise InputError(\r
                f"The equations for the {what} have infinitely many solutions, so they can't be "\r
                "listed one by one."\r
            )\r
        if all(is_real(value) for value in values):\r
            found.add(values)\r
    return sorted(found, key=lambda values: [float(sympy.N(value)) for value in values])\r
\r
\r
def is_real(value):\r
    if value.is_real is not None:\r
        return value.is_real\r
    approximate = complex(sympy.N(value, 20))\r
    return abs(approximate.imag) <= 1e-15 * max(1, abs(approximate.real))\r
\r
\r
def point_latex(point):\r
    """A point in exact form, like (1/2, -1): answers here are exact, so 1/2\r
    isn't shown as the decimal 0.5."""\r
    return rf"\\left({', '.join(to_latex(value) for value in point)}\\right)"\r
\r
\r
def same_points(first, second):\r
    return sorted(first, key=str) == sorted(second, key=str)\r
\r
\r
# Critical points and the second-derivative test\r
\r
\r
def substitution_steps(equations, names, solutions):\r
    """How the system ∇f = 0 is solved by hand, when it can be: solve one\r
    equation for one variable, put that into the other equation, and solve it.\r
    Returns substeps, or [] when this route doesn't give exactly SymPy's\r
    solutions (it can lose some, for example by dividing by 0)."""\r
    variables = (X, Y)\r
    tries = []\r
    for index, equation in enumerate(equations):\r
        for variable in variables:\r
            try:\r
                solved = sympy.solve(equation, variable)\r
            except (NotImplementedError, ValueError, TypeError):\r
                continue\r
            if len(solved) == 1 and variable not in solved[0].free_symbols:\r
                # A value with no other variable, like x = 1, reads best first.\r
                tries.append((len(solved[0].free_symbols), index, variable, solved[0]))\r
    for _, index, variable, value in sorted(tries, key=lambda item: item[:2]):\r
        other_variable = Y if variable == X else X\r
        other_equation = sympy.factor(sympy.expand(equations[1 - index].subs(variable, value)))\r
        if other_equation == 0:\r
            continue\r
        try:\r
            others = [root for root in sympy.solve(other_equation, other_variable) if is_real(root)]\r
        except (NotImplementedError, ValueError, TypeError):\r
            continue\r
        points = []\r
        for other in others:\r
            first = sympy.simplify(value.subs(other_variable, other))\r
            points.append((first, other) if variable == X else (other, first))\r
        if not same_points(points, solutions):\r
            continue\r
        name, other_name = to_latex(variable), to_latex(other_variable)\r
        substituted = (\r
            rf"{to_latex(other_equation)} = 0" if other_equation.free_symbols else None\r
        )\r
        steps = [\r
            make_step(\r
                f"Solve for {name}",\r
                rf"Solve \${names[index]} = 0$ for \${name}$.",\r
                [rf"{to_latex(equations[index])} = 0 \\quad\\Longrightarrow\\quad {name} = {to_latex(value)}"],\r
            )\r
        ]\r
        if substituted is not None:\r
            roots = r" \\text{ or } ".join(\r
                rf"{other_name} = {to_latex(root)}"\r
                for root in sorted(set(others), key=lambda root: float(sympy.N(root)))\r
            )\r
            steps.append(\r
                make_step(\r
                    "Substitute",\r
                    rf"Put \${name} = {to_latex(value)}$ into \${names[1 - index]} = 0$, factor, and keep "\r
                    r"the real solutions.",\r
                    [rf"{substituted} \\quad\\Longrightarrow\\quad {roots}"],\r
                )\r
            )\r
        return steps\r
    return []\r
\r
\r
def second_derivative(first, variable, first_name, name):\r
    d = Differentiation(variable, partial=True)\r
    derivative, steps, _ = derivative_with_steps(first, d, (X, Y))\r
    derivative = sympy.simplify(derivative)\r
    step = make_step(\r
        f"Partial derivative in {d.name}",\r
        rf"Differentiate \${first_name}$ with respect to \${d.name}$.",\r
        [d.of(first), to_latex(derivative)],\r
        steps,\r
    )\r
    return derivative, step, name\r
\r
\r
CLASSIFICATIONS = {\r
    "minimum": ("Local minimum", r"$D > 0$ and $f_{xx} > 0$: the surface curves up in every direction, so $f$ has a local minimum here."),\r
    "maximum": ("Local maximum", r"$D > 0$ and $f_{xx} < 0$: the surface curves down in every direction, so $f$ has a local maximum here."),\r
    "saddle": ("Saddle point", r"$D < 0$: the surface curves up in some directions and down in others, so this is a saddle point, neither a maximum nor a minimum."),\r
    "unknown": ("No conclusion", r"$D = 0$, so the second-derivative test gives no conclusion here; $f$ could have a maximum, a minimum, or a saddle point."),\r
}\r
\r
\r
def classify(d_value, fxx_value):\r
    if d_value > 0:\r
        return "minimum" if fxx_value > 0 else "maximum"\r
    if d_value < 0:\r
        return "saddle"\r
    return "unknown"\r
\r
\r
def solve_critical(function):\r
    """The critical points of f(x, y), classified. Returns the steps and, for\r
    each point, its classification and f's value there."""\r
    report("Finding the critical points…")\r
    gradient_step, gradient = gradient_steps(function, (X, Y))\r
    fx, fy = (sympy.simplify(partial) for partial in gradient)\r
    points = real_solutions([fx, fy], [X, Y], "critical points")\r
    substeps = substitution_steps([fx, fy], ("f_x", "f_y"), points)\r
    listed = r", \\ ".join(point_latex(point) for point in points) if points else r"\\text{none}"\r
    steps = [\r
        gradient_step,\r
        make_step(\r
            "Critical points",\r
            r"At a local maximum or minimum the tangent plane is horizontal, so both partial "\r
            r"derivatives are $0$. Solve $f_x = 0$ and $f_y = 0$ together.",\r
            [\r
                separate(\r
                    rf"{to_latex(fx)} = 0",\r
                    rf"{to_latex(fy)} = 0",\r
                    rf"\\text{{critical points: }} {listed}",\r
                )\r
            ],\r
            substeps,\r
        ),\r
    ]\r
    if not points:\r
        return {"steps": steps, "points": [], "fx": fx, "fy": fy}\r
\r
    report("Applying the second-derivative test…")\r
    fxx, fxx_step, _ = second_derivative(fx, X, "f_x", "f_{xx}")\r
    fyy, fyy_step, _ = second_derivative(fy, Y, "f_y", "f_{yy}")\r
    fxy, fxy_step, _ = second_derivative(fx, Y, "f_x", "f_{xy}")\r
    discriminant = sympy.simplify(fxx * fyy - fxy**2)\r
    steps.append(\r
        make_step(\r
            "Second partial derivatives",\r
            r"The second-derivative test uses $f_{xx}$, $f_{yy}$, and $f_{xy}$, combined into "\r
            r"$D = f_{xx} f_{yy} - f_{xy}^2$.",\r
            [\r
                separate(\r
                    rf"f_{{xx}} = {to_latex(fxx)}, \\quad f_{{yy}} = {to_latex(fyy)}, \\quad f_{{xy}} = {to_latex(fxy)}",\r
                    rf"D(x, y) = \\left({to_latex(fxx)}\\right)\\left({to_latex(fyy)}\\right) - "\r
                    rf"\\left({to_latex(fxy)}\\right)^2 = {to_latex(discriminant)}",\r
                )\r
            ],\r
            [fxx_step, fyy_step, fxy_step],\r
        )\r
    )\r
    classified = []\r
    for point in points:\r
        substitutions = {X: point[0], Y: point[1]}\r
        d_value = sympy.simplify(discriminant.subs(substitutions))\r
        fxx_value = sympy.simplify(fxx.subs(substitutions))\r
        value = sympy.simplify(function.subs(substitutions))\r
        kind = classify(d_value, fxx_value)\r
        at = point_latex(point)\r
        steps.append(\r
            make_step(\r
                f"Second-derivative test at {at}",\r
                CLASSIFICATIONS[kind][1],\r
                [\r
                    separate(\r
                        rf"D{at} = {latex_value(d_value)}, \\quad f_{{xx}}{at} = {latex_value(fxx_value)}",\r
                        rf"f{at} = {latex_value(value)}",\r
                    )\r
                ],\r
            )\r
        )\r
        classified.append({"point": point, "kind": kind, "value": value, "d": d_value})\r
    return {"steps": steps, "points": classified, "fx": fx, "fy": fy}\r
\r
\r
def numerical_gradient(function, variables, point):\r
    """∇f at the point by numerical differentiation of the typed function."""\r
    as_numeric = numeric_function(function, variables)\r
    with mpmath.workdps(CHECK_DIGITS):\r
        start = [mpmath.mpf(str(sympy.N(value, CHECK_DIGITS))) for value in point]\r
        components = []\r
        for index in range(len(variables)):\r
\r
            def along(s, index=index):\r
                moved = list(start)\r
                moved[index] += s\r
                return as_numeric(*moved)\r
\r
            try:\r
                component = mpmath.diff(along, 0)\r
            except Exception:  # Numerical differentiation fails in many ways; all mean "no value".\r
                return None\r
            if isinstance(component, mpmath.mpc):\r
                return None\r
            components.append(component)\r
        return components\r
\r
\r
def float_function(expression, variables):\r
    return sympy.lambdify(variables, expression, modules="math")\r
\r
\r
def newton_roots(fx, fy, half_width):\r
    """Critical points found by Newton's method from a grid of starting points:\r
    an independent search, so a critical point SymPy missed is noticed."""\r
    gradient = [float_function(partial, (X, Y)) for partial in (fx, fy)]\r
    hessian = [[float_function(sympy.diff(partial, variable), (X, Y)) for variable in (X, Y)] for partial in (fx, fy)]\r
    roots = []\r
    for i in range(NEWTON_GRID):\r
        for j in range(NEWTON_GRID):\r
            x = -half_width + 2 * half_width * i / (NEWTON_GRID - 1) + 1e-3\r
            y = -half_width + 2 * half_width * j / (NEWTON_GRID - 1) + 2e-3\r
            try:\r
                for _ in range(NEWTON_STEPS):\r
                    g = [component(x, y) for component in gradient]\r
                    (a, b), (c, d) = ([entry(x, y) for entry in row] for row in hessian)\r
                    determinant = a * d - b * c\r
                    if determinant == 0:\r
                        break\r
                    dx = (d * g[0] - b * g[1]) / determinant\r
                    dy = (a * g[1] - c * g[0]) / determinant\r
                    x, y = x - dx, y - dy\r
                    if abs(dx) + abs(dy) < 1e-13 * (1 + abs(x) + abs(y)):\r
                        break\r
                g = [component(x, y) for component in gradient]\r
            except (ValueError, ZeroDivisionError, OverflowError, TypeError):\r
                continue\r
            if not (isinstance(x, float) and isinstance(y, float)):\r
                continue\r
            if abs(x) <= half_width and abs(y) <= half_width and math.hypot(*g) < 1e-9:\r
                roots.append((x, y))\r
    return roots\r
\r
\r
def critical_points_check(function, solved):\r
    points = [item["point"] for item in solved["points"]]\r
    for point in points:\r
        numeric = numerical_gradient(function, (X, Y), point)\r
        if numeric is None:\r
            return {"status": "unchecked", "detail": "The critical points couldn't be checked numerically."}\r
        if max(abs(component) for component in numeric) > mpmath.mpf("1e-10"):\r
            return {\r
                "status": "failed",\r
                "detail": f"Numerical differentiation gives $\\\\nabla f \\\\neq \\\\mathbf{{0}}$ at \${point_latex(point)}$. "\r
                "Treat this answer with caution.",\r
            }\r
    floats = [tuple(float(sympy.N(value)) for value in point) for point in points]\r
    half_width = max([NEWTON_HALF_WIDTH] + [1.5 * max(abs(value) for value in point) for point in floats])\r
    report("Searching for other critical points…")\r
    for root in newton_roots(solved["fx"], solved["fy"], half_width):\r
        if all(math.hypot(root[0] - x, root[1] - y) > 1e-4 * (1 + math.hypot(x, y)) for x, y in floats):\r
            return {\r
                "status": "failed",\r
                "detail": f"Newton's method finds another critical point, near "\r
                f"$({root[0]:.4f}, {root[1]:.4f})$, which isn't in the list. Treat this answer with caution.",\r
            }\r
    side = f"{half_width:g}"\r
    found = "gives $\\\\nabla f = \\\\mathbf{0}$ at each point, and " if points else ""\r
    return {\r
        "status": "verified",\r
        "detail": f"Numerical differentiation {found}Newton's method, started from "\r
        f"{NEWTON_GRID * NEWTON_GRID} points across the square $[-{side}, {side}] \\\\times [-{side}, {side}]$, "\r
        + ("finds no other critical points there." if points else "finds no critical points there."),\r
    }\r
\r
\r
def neighbors_check(function, solved):\r
    """Compares f at each critical point with f on a small circle around it: all\r
    higher at a local minimum, all lower at a local maximum, both at a saddle."""\r
    as_numeric = numeric_function(function, (X, Y))\r
    tested = [item for item in solved["points"] if item["kind"] != "unknown"]\r
    if not tested:\r
        return None\r
    with mpmath.workdps(40):\r
        for item in tested:\r
            a, b = (mpmath.mpf(str(sympy.N(value, 40))) for value in item["point"])\r
            try:\r
                center = as_numeric(a, b)\r
                differences = [\r
                    as_numeric(\r
                        a + NEIGHBOR_RADIUS * mpmath.cos(2 * mpmath.pi * index / NEIGHBOR_COUNT),\r
                        b + NEIGHBOR_RADIUS * mpmath.sin(2 * mpmath.pi * index / NEIGHBOR_COUNT),\r
                    )\r
                    - center\r
                    for index in range(NEIGHBOR_COUNT)\r
                ]\r
            except Exception:  # Evaluation fails in many ways; all mean "unchecked".\r
                return {"status": "unchecked", "detail": "f couldn't be evaluated near the critical points."}\r
            if any(isinstance(difference, mpmath.mpc) for difference in differences):\r
                return {"status": "unchecked", "detail": "f couldn't be evaluated near the critical points."}\r
            higher = sum(1 for difference in differences if difference > 0)\r
            lower = sum(1 for difference in differences if difference < 0)\r
            agrees = {\r
                "minimum": higher == NEIGHBOR_COUNT,\r
                "maximum": lower == NEIGHBOR_COUNT,\r
                "saddle": higher > 0 and lower > 0,\r
            }[item["kind"]]\r
            if not agrees:\r
                return {\r
                    "status": "failed",\r
                    "detail": f"Near \${point_latex(item['point'])}$, f doesn't behave like a "\r
                    f"{CLASSIFICATIONS[item['kind']][0].lower()}. Treat this answer with caution.",\r
                }\r
    return {\r
        "status": "verified",\r
        "detail": f"At {NEIGHBOR_COUNT} points on a circle of radius $10^{{-4}}$ around each critical point, "\r
        "f is higher than at the point around each local minimum, lower around each local maximum, "\r
        "and both higher and lower around each saddle point.",\r
    }\r
\r
\r
def picture_window(points, minimum=PICTURE_HALF_WIDTH):\r
    """A square around the points: its center and half width."""\r
    floats = [[float(sympy.N(value)) for value in point] for point in points] or [[0.0, 0.0]]\r
    xs, ys = [point[0] for point in floats], [point[1] for point in floats]\r
    center = ((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2)\r
    reach = max(max(xs) - min(xs), max(ys) - min(ys)) / 2\r
    return center, max(minimum, round(1.6 * reach + 0.5, 1))\r
\r
\r
def critical_points(function):\r
    if function.has(Z):\r
        raise InputError("Critical points here are for f(x, y). For f(x, y, z), use a constraint g = k.")\r
    only_variables(function, (X, Y), "f")\r
    solved = solve_critical(function)\r
    points = solved["points"]\r
    results = [\r
        {\r
            "label": "Critical points",\r
            "latex": r", \\ ".join(point_latex(item["point"]) for item in points) if points else r"\\text{none}",\r
        }\r
    ]\r
    for item in points:\r
        at = point_latex(item["point"])\r
        name = CLASSIFICATIONS[item["kind"]][0]\r
        latex = rf"f{at} = {latex_value(item['value'])}" if item["kind"] != "unknown" else rf"D{at} = 0"\r
        results.append({"label": f"{name} at \${at}$", "latex": latex})\r
    report("Checking the answer numerically…")\r
    checks = [{"label": "Critical points", "check": critical_points_check(function, solved)}]\r
    neighbors = neighbors_check(function, solved)\r
    if neighbors is not None:\r
        checks.append({"label": "Second-derivative test", "check": neighbors})\r
    center, half_width = picture_window([item["point"] for item in points])\r
    as_numeric = numeric_function(function, (X, Y))\r
    xs, ys, z = sample_square(as_numeric, center, half_width)\r
    return {\r
        "ok": True,\r
        "operation": "optimize",\r
        "kind": "critical",\r
        "functionLatex": rf"f(x, y) = {to_latex(function)}",\r
        "results": results,\r
        "checks": checks,\r
        "steps": solved["steps"],\r
        "graph": {\r
            "kind": "critical",\r
            "surface": {"x": xs, "y": ys, "z": z, "point": [center[0], center[1], None]},\r
            "points": [\r
                {\r
                    "point": [float(sympy.N(value)) for value in (*item["point"], item["value"])],\r
                    "kind": item["kind"],\r
                }\r
                for item in points\r
            ],\r
        },\r
    }\r
\r
\r
# Lagrange multipliers\r
\r
\r
def quadratic_shape(constraint, variables):\r
    """For g of degree 2 whose quadratic part is definite (an ellipse or\r
    ellipsoid, when g = k has points): (A, b, c) with g = vᵀAv + b·v + c.\r
    None for any other g."""\r
    try:\r
        polynomial = sympy.Poly(constraint, *variables)\r
    except sympy.PolynomialError:\r
        return None\r
    if polynomial.total_degree() != 2 or not all(c.is_Rational for c in polynomial.coeffs()):\r
        return None\r
    size = len(variables)\r
    matrix = sympy.Matrix(size, size, lambda i, j: sympy.diff(constraint, variables[i], variables[j]) / 2)\r
    if not (matrix.is_positive_definite or (-matrix).is_positive_definite):\r
        return None\r
    linear = sympy.Matrix([sympy.diff(constraint, v).subs({w: 0 for w in variables}) for v in variables])\r
    constant = constraint.subs({v: 0 for v in variables})\r
    return matrix, linear, constant\r
\r
\r
def shape_name(matrix):\r
    size = matrix.shape[0]\r
    round_shape = matrix == matrix[0, 0] * sympy.eye(size)\r
    if size == 2:\r
        return "circle" if round_shape else "ellipse"\r
    return "sphere" if round_shape else "ellipsoid"\r
\r
\r
def lagrange_route(equations, variables, constraint, level, points):\r
    """How the Lagrange system is solved by hand, when one of two usual routes\r
    gives exactly SymPy's points: solve each equation ∇f = λ∇g for its own\r
    variable and substitute into the constraint, or (in the plane) eliminate λ\r
    with f_x g_y - f_y g_x = 0. Returns substeps, or []."""\r
    names = [to_latex(variable) for variable in variables]\r
    lambda_name = to_latex(LAMBDA)\r
    # Route 1: each variable in terms of λ.\r
    expressions = {}\r
    for equation, variable in zip(equations, variables):\r
        try:\r
            solved = sympy.solve(equation, variable)\r
        except (NotImplementedError, ValueError, TypeError):\r
            solved = []\r
        if len(solved) != 1 or solved[0].free_symbols - {LAMBDA} or LAMBDA not in solved[0].free_symbols:\r
            expressions = None\r
            break\r
        expressions[variable] = solved[0]\r
    if expressions:\r
        in_lambda = sympy.factor(sympy.together(constraint.subs(expressions)))\r
        try:\r
            lambdas = [value for value in sympy.solve(sympy.Eq(in_lambda, level), LAMBDA) if is_real(value)]\r
        except (NotImplementedError, ValueError, TypeError):\r
            lambdas = []\r
        found = [tuple(sympy.simplify(expressions[v].subs(LAMBDA, value)) for v in variables) for value in lambdas]\r
        if lambdas and same_points(found, points):\r
            lambdas = sorted(set(lambdas), key=lambda value: float(sympy.N(value)))\r
            equation = rf"{to_latex(in_lambda)} = {to_latex(level)}"\r
            solved_text = r" \\text{ or } ".join(rf"{lambda_name} = {to_latex(value)}" for value in lambdas)\r
            return [\r
                make_step(\r
                    "Solve for each variable",\r
                    rf"Solve each equation for its own variable, in terms of \${lambda_name}$.",\r
                    [r", \\quad ".join(rf"{name} = {to_latex(expressions[v])}" for name, v in zip(names, variables))],\r
                ),\r
                make_step(\r
                    "Substitute into the constraint",\r
                    rf"Put these into the constraint, which leaves one equation in \${lambda_name}$.",\r
                    # Already solved, like λ = 2, when the equation is that simple.\r
                    [equation if equation == solved_text else rf"{equation} \\quad\\Longrightarrow\\quad {solved_text}"],\r
                ),\r
            ]\r
    # Route 2, in the plane: ∇f and ∇g are parallel when f_x g_y - f_y g_x = 0.\r
    if len(variables) == 2:\r
        (fx, gx), (fy, gy) = equations_parts(equations, variables)\r
        parallel = sympy.factor(sympy.expand(fx * gy - fy * gx))\r
        if parallel == 0:\r
            return []\r
        _, factors = sympy.factor_list(parallel)\r
        cases, found = [], []\r
        for factor, _ in factors:\r
            if not factor.free_symbols:\r
                continue\r
            try:\r
                solutions = real_solutions([factor, constraint - level], list(variables), "Lagrange equations")\r
            except InputError:\r
                return []\r
            found += solutions\r
            listed = r", \\ ".join(point_latex(point) for point in solutions) if solutions else r"\\text{no real points}"\r
            cases.append(\r
                rf"{to_latex(factor)} = 0 \\text{{ and }} {to_latex(constraint)} = {to_latex(level)} "\r
                rf"\\quad\\Longrightarrow\\quad {listed}"\r
            )\r
        if same_points(list(set(found)), points):\r
            return [\r
                make_step(\r
                    "Eliminate λ",\r
                    r"$\\nabla f = \\lambda \\nabla g$ says the gradients are parallel, which in the plane "\r
                    r"means $f_x g_y - f_y g_x = 0$. Factor it.",\r
                    [rf"f_x g_y - f_y g_x = {to_latex(parallel)} = 0"],\r
                ),\r
                make_step(\r
                    "Solve with the constraint",\r
                    r"Each factor that can be $0$ gives a case; solve it together with the constraint.",\r
                    [separate(*cases)],\r
                ),\r
            ]\r
    return []\r
\r
\r
def equations_parts(equations, variables):\r
    """(f_v, g_v) for each variable, read back from f_v - λ g_v."""\r
    parts = []\r
    for equation in equations:\r
        expanded = sympy.expand(equation)\r
        g_part = -expanded.coeff(LAMBDA)\r
        parts.append((sympy.expand(expanded + LAMBDA * g_part), g_part))\r
    return parts\r
\r
\r
def solve_lagrange(function, constraint, level, variables):\r
    """The extreme values of f on g = k. Returns the steps, the candidates with\r
    f's values, and, when g = k is an ellipse or ellipsoid, the maximum and\r
    minimum."""\r
    names = [to_latex(variable) for variable in variables]\r
    report("Finding the gradients…")\r
    f_step, f_gradient = gradient_steps(function, variables)\r
    g_step, g_gradient = gradient_steps(constraint, variables, "g")\r
    equations = [sympy.expand(fv - LAMBDA * gv) for fv, gv in zip(f_gradient, g_gradient)]\r
    lambda_name = to_latex(LAMBDA)\r
    system = [\r
        rf"{to_latex(fv)} = {lambda_name}\\left({to_latex(gv)}\\right)" if gv.is_Add else rf"{to_latex(fv)} = {to_latex(LAMBDA * gv)}"\r
        for fv, gv in zip(f_gradient, g_gradient)\r
    ]\r
    system.append(rf"{to_latex(constraint)} = {to_latex(level)}")\r
    report("Solving the Lagrange equations…")\r
    solutions = real_solutions(equations + [constraint - level], [*variables, LAMBDA], "Lagrange equations")\r
    by_point = {}\r
    for *point, multiplier in solutions:\r
        by_point.setdefault(tuple(point), multiplier)\r
    points = sorted(by_point, key=lambda point: [float(sympy.N(value)) for value in point])\r
    # Lagrange's condition needs ∇g ≠ 0; points of g = k where ∇g = 0 are\r
    # candidates too.\r
    singular = [\r
        tuple(point)\r
        for point in real_solutions(list(g_gradient) + [constraint - level], list(variables), "points where ∇g = 0")\r
        if tuple(point) not in by_point\r
    ]\r
    route = lagrange_route(equations, variables, constraint, level, points)\r
    listed = (\r
        r" \\\\ ".join(\r
            rf"{point_latex(point)}, \\quad {lambda_name} = {latex_value(by_point[point])}" for point in points\r
        )\r
        if points\r
        else r"\\text{no real solutions}"\r
    )\r
    steps = [\r
        f_step,\r
        g_step,\r
        make_step(\r
            "Lagrange equations",\r
            rf"At a largest or smallest value of $f$ on the constraint, $\\nabla f$ is parallel to "\r
            rf"$\\nabla g$: $\\nabla f = {lambda_name} \\nabla g$ for some number \${lambda_name}$, the "\r
            r"Lagrange multiplier. Together with the constraint, that is one equation per unknown.",\r
            [separate(*system)],\r
        ),\r
        make_step(\r
            "Solve the system",\r
            r"Solve the equations together; only $(x, y)$"\r
            + (r" or $(x, y, z)$" if len(variables) == 3 else "")\r
            + r" matters for the answer.",\r
            [r"\\begin{gathered}" + listed + r"\\end{gathered}"],\r
            route,\r
        ),\r
    ]\r
    if singular:\r
        steps.append(\r
            make_step(\r
                "Points where ∇g = 0",\r
                r"The method needs $\\nabla g \\neq \\mathbf{0}$, so points of the constraint where "\r
                r"$\\nabla g = \\mathbf{0}$ are candidates too.",\r
                [r", \\ ".join(point_latex(point) for point in singular)],\r
            )\r
        )\r
    candidates = points + singular\r
    values = {point: sympy.simplify(function.subs(dict(zip(variables, point)))) for point in candidates}\r
    if candidates:\r
        steps.append(\r
            make_step(\r
                "Values at the candidates",\r
                r"Evaluate $f$ at each point found.",\r
                [separate(*(rf"f{point_latex(point)} = {latex_value(values[point])}" for point in candidates))],\r
            )\r
        )\r
    shape = quadratic_shape(sympy.expand(constraint), variables)\r
    solved = {\r
        "steps": steps,\r
        "candidates": candidates,\r
        "values": values,\r
        "multipliers": by_point,\r
        "shape": shape,\r
        "maximum": None,\r
        "minimum": None,\r
    }\r
    if not candidates:\r
        return solved\r
    numbers = {point: float(sympy.N(values[point])) for point in candidates}\r
    largest = max(numbers.values())\r
    smallest = min(numbers.values())\r
    tolerance = 1e-12 * max(1, abs(largest), abs(smallest))\r
    top = [point for point in candidates if numbers[point] >= largest - tolerance]\r
    bottom = [point for point in candidates if numbers[point] <= smallest + tolerance]\r
    if shape is not None:\r
        kind = shape_name(shape[0])\r
        solved.update(maximum=(values[top[0]], top), minimum=(values[bottom[0]], bottom), kind=kind)\r
        steps.append(\r
            make_step(\r
                "Largest and smallest values",\r
                rf"The constraint is {'an' if kind[0] in 'ae' else 'a'} {kind}: closed and bounded, so "\r
                r"$f$ has a largest and a smallest value on it, and both are among the candidates.",\r
                [\r
                    separate(\r
                        rf"\\text{{maximum: }} {extreme_latex(top, values[top[0]])}",\r
                        rf"\\text{{minimum: }} {extreme_latex(bottom, values[bottom[0]])}",\r
                    )\r
                ],\r
            )\r
        )\r
    elif len(candidates) == 1:\r
        steps.append(\r
            make_step(\r
                "The only candidate",\r
                r"The constraint isn't known to be closed and bounded (like a circle or a sphere), so "\r
                r"$f$ may have no largest or no smallest value on it. If it has one, it is at this "\r
                r"point; a picture or another argument shows which.",\r
                [extreme_latex(top, values[top[0]])],\r
            )\r
        )\r
    else:\r
        steps.append(\r
            make_step(\r
                "Largest and smallest candidates",\r
                r"The constraint isn't known to be closed and bounded (like a circle or a sphere), so "\r
                r"$f$ may have no largest or no smallest value on it. If it has one, it is among the "\r
                r"candidates; a picture or another argument shows which.",\r
                [\r
                    separate(\r
                        rf"\\text{{largest candidate: }} {extreme_latex(top, values[top[0]])}",\r
                        rf"\\text{{smallest candidate: }} {extreme_latex(bottom, values[bottom[0]])}",\r
                    )\r
                ],\r
            )\r
        )\r
    return solved\r
\r
\r
def extreme_latex(points, value):\r
    return " = ".join(rf"f{point_latex(point)}" for point in points) + rf" = {latex_value(value)}"\r
\r
\r
def lagrange_points_check(function, constraint, level, variables, candidates):\r
    """At each candidate: g = k to 30 digits, and ∇f, ∇g (by numerical\r
    differentiation) parallel."""\r
    as_numeric = numeric_function(constraint, variables)\r
    with mpmath.workdps(CHECK_DIGITS):\r
        for point in candidates:\r
            at = [mpmath.mpf(str(sympy.N(value, CHECK_DIGITS))) for value in point]\r
            try:\r
                g_value = as_numeric(*at)\r
            except Exception:  # Evaluation fails in many ways; all mean "unchecked".\r
                g_value = None\r
            f_gradient = numerical_gradient(function, variables, point)\r
            g_gradient = numerical_gradient(constraint, variables, point)\r
            if g_value is None or isinstance(g_value, mpmath.mpc) or f_gradient is None or g_gradient is None:\r
                return {"status": "unchecked", "detail": "The candidates couldn't be checked numerically."}\r
            target = mpmath.mpf(str(sympy.N(level, CHECK_DIGITS)))\r
            on_constraint = abs(g_value - target) <= CHECK_TOLERANCE * max(1, abs(target))\r
            if len(variables) == 2:\r
                crosses = [f_gradient[0] * g_gradient[1] - f_gradient[1] * g_gradient[0]]\r
            else:\r
                f1, f2, f3 = f_gradient\r
                g1, g2, g3 = g_gradient\r
                crosses = [f2 * g3 - f3 * g2, f3 * g1 - f1 * g3, f1 * g2 - f2 * g1]\r
            scale = max(1, mpmath.norm(f_gradient) * mpmath.norm(g_gradient))\r
            parallel = all(abs(cross) <= mpmath.mpf("1e-10") * scale for cross in crosses)\r
            if not (on_constraint and parallel):\r
                return {\r
                    "status": "failed",\r
                    "detail": f"At \${point_latex(point)}$ the numbers don't agree: "\r
                    + ("the point isn't on the constraint." if not on_constraint else "∇f isn't parallel to ∇g.")\r
                    + " Treat this answer with caution.",\r
                }\r
    return {\r
        "status": "verified",\r
        "detail": "At each candidate, g equals the constraint's value to 30 digits, and numerical "\r
        "differentiation gives ∇f parallel to ∇g (or ∇g = 0).",\r
    }\r
\r
\r
def fibonacci_directions(count):\r
    """count directions spread evenly over the sphere."""\r
    golden = math.pi * (3 - math.sqrt(5))\r
    for index in range(count):\r
        z = 1 - 2 * (index + 0.5) / count\r
        radius = math.sqrt(1 - z * z)\r
        yield (radius * math.cos(golden * index), radius * math.sin(golden * index), z)\r
\r
\r
def extremes_check(function, variables, level, solved):\r
    """Samples the ellipse or ellipsoid g = k and compares f there with the\r
    maximum and minimum: an independent check that no candidate was missed."""\r
    matrix, linear, constant = solved["shape"]\r
    center = -matrix.inv() * linear / 2\r
    center_value = (center.T * matrix * center)[0] + linear.dot(center) + constant\r
    a = [[float(entry) for entry in row] for row in matrix.tolist()]\r
    c = [float(value) for value in center]\r
    room = float(level - center_value)\r
    as_float = float_function(function, variables)\r
    if len(variables) == 2:\r
        directions = [\r
            (math.cos(2 * math.pi * index / CURVE_SAMPLES), math.sin(2 * math.pi * index / CURVE_SAMPLES))\r
            for index in range(CURVE_SAMPLES)\r
        ]\r
    else:\r
        directions = list(fibonacci_directions(SURFACE_SAMPLES))\r
    samples = []\r
    for u in directions:\r
        curvature = sum(a[i][j] * u[i] * u[j] for i in range(len(u)) for j in range(len(u)))\r
        reach = math.sqrt(room / curvature)\r
        try:\r
            samples.append(as_float(*(c[i] + reach * u[i] for i in range(len(u)))))\r
        except (ValueError, ZeroDivisionError, OverflowError):\r
            return {"status": "unchecked", "detail": "f couldn't be evaluated on the constraint."}\r
    maximum = float(sympy.N(solved["maximum"][0]))\r
    minimum = float(sympy.N(solved["minimum"][0]))\r
    spread = max(1.0, maximum - minimum)\r
    above = max(samples) - maximum\r
    below = minimum - min(samples)\r
    where = "curve" if len(variables) == 2 else "surface"\r
    if above > 1e-9 * spread or below > 1e-9 * spread:\r
        return {\r
            "status": "failed",\r
            "detail": f"A point of the constraint {where} gives f = {max(samples) if above > 0 else min(samples):.6g}, "\r
            "beyond the maximum or minimum found. Treat this answer with caution.",\r
        }\r
    gap = max(0.0, -above, -below)\r
    if gap > 1e-3 * spread:\r
        return {\r
            "status": "failed",\r
            "detail": "Points sampled over the constraint don't come close to the maximum or minimum found. "\r
            "Treat this answer with caution.",\r
        }\r
    return {\r
        "status": "verified",\r
        "detail": f"f was evaluated at {len(samples):,} points spread over the {solved['kind']}: none is above "\r
        "the maximum or below the minimum, and the closest "\r
        + (f"come within {gap:.2g} of them." if gap > 1e-9 * spread else "match them."),\r
    }\r
\r
\r
def lagrange(function, constraint, level_text):\r
    if constraint is None:\r
        raise InputError("Enter the constraint function g.")\r
    variables = (X, Y, Z) if function.has(Z) or constraint.has(Z) else (X, Y)\r
    only_variables(function, variables, "f")\r
    only_variables(constraint, variables, "g")\r
    if not constraint.free_symbols:\r
        raise InputError("The constraint g must use the variables; a constant g gives no curve or surface.")\r
    level = number(level_text, "constraint's value k")\r
    solved = solve_lagrange(function, constraint, level, variables)\r
    names = ", ".join(to_latex(variable) for variable in variables)\r
    shape = solved["shape"]\r
    if shape is not None:\r
        matrix, linear, constant = shape\r
        center = -matrix.inv() * linear / 2\r
        center_value = sympy.simplify((center.T * matrix * center)[0] + linear.dot(center) + constant)\r
        if sympy.simplify((level - center_value) / matrix[0, 0]) < 0:\r
            raise InputError(f"$g({names}) = {to_latex(level)}$ has no real points, so there is nothing to optimize.")\r
    candidates, values = solved["candidates"], solved["values"]\r
    results = [\r
        {\r
            "label": "Candidates",\r
            "latex": r", \\ ".join(rf"f{point_latex(point)} = {latex_value(values[point])}" for point in candidates)\r
            if candidates\r
            else r"\\text{none}",\r
        }\r
    ]\r
    if solved["maximum"] is not None:\r
        results += [\r
            {"label": "Maximum value", "latex": extreme_latex(solved["maximum"][1], solved["maximum"][0])},\r
            {"label": "Minimum value", "latex": extreme_latex(solved["minimum"][1], solved["minimum"][0])},\r
        ]\r
    report("Checking the answer numerically…")\r
    checks = []\r
    if candidates:\r
        checks.append(\r
            {\r
                "label": "Candidates",\r
                "check": lagrange_points_check(function, constraint, level, variables, candidates),\r
            }\r
        )\r
    if solved["maximum"] is not None:\r
        checks.append({"label": "Maximum and minimum", "check": extremes_check(function, variables, level, solved)})\r
    return {\r
        "ok": True,\r
        "operation": "optimize",\r
        "kind": "lagrange",\r
        "functionLatex": rf"f({names}) = {to_latex(function)}, \\text{{ subject to }} {to_latex(constraint)} = {to_latex(level)}",\r
        "results": results,\r
        "checks": checks,\r
        "steps": solved["steps"],\r
        "graph": lagrange_graph(function, constraint, level, candidates, values, solved) if len(variables) == 2 else None,\r
    }\r
\r
\r
def contour_grid(function, center, half_width):\r
    """f on a square grid, as rows (one per y), for drawing level curves."""\r
    as_float = float_function(function, (X, Y))\r
    xs = [round(center[0] - half_width + 2 * half_width * i / (CONTOUR_GRID - 1), 6) for i in range(CONTOUR_GRID)]\r
    ys = [round(center[1] - half_width + 2 * half_width * j / (CONTOUR_GRID - 1), 6) for j in range(CONTOUR_GRID)]\r
    rows = []\r
    for y in ys:\r
        row = []\r
        for x in xs:\r
            try:\r
                value = as_float(x, y)\r
                row.append(round(value, 6) if isinstance(value, float) and math.isfinite(value) else None)\r
            except (ValueError, ZeroDivisionError, OverflowError, TypeError):\r
                row.append(None)\r
        rows.append(row)\r
    return xs, ys, rows\r
\r
\r
def lagrange_graph(function, constraint, level, candidates, values, solved):\r
    """The Solver's picture for f(x, y) on g = k: f and g on a grid (the page\r
    draws level curves from them), and the candidates."""\r
    center, half_width = picture_window(candidates, 2.0)\r
    xs, ys, f_rows = contour_grid(function, center, half_width)\r
    _, _, g_rows = contour_grid(constraint, center, half_width)\r
    maximum = solved["maximum"][1] if solved["maximum"] else []\r
    minimum = solved["minimum"][1] if solved["minimum"] else []\r
    return {\r
        "kind": "lagrange",\r
        "x": xs,\r
        "y": ys,\r
        "f": f_rows,\r
        "g": g_rows,\r
        "level": float(sympy.N(level)),\r
        "candidates": [\r
            {\r
                "point": [float(sympy.N(value)) for value in point],\r
                "value": float(sympy.N(values[point])),\r
                "kind": "maximum" if point in maximum else "minimum" if point in minimum else "candidate",\r
            }\r
            for point in candidates\r
        ],\r
    }\r
\r
\r
def optimize(function, kind, constraint=None, level_text=None):\r
    if kind == "critical":\r
        return critical_points(function)\r
    if kind == "lagrange":\r
        return lagrange(function, constraint, level_text)\r
    raise InputError("Choose critical points of f(x, y), or extreme values on a constraint g = k.")\r
\r
\r
# The lesson picture\r
\r
\r
def constraint_picture(function, constraint, x_of_t, y_of_t, interval, divisions):\r
    """The lesson picture: f(x, y) on a fixed square (the page draws level\r
    curves from it), the constraint curve, and at each slider position the\r
    point, f, ∇f, and ∇g there."""\r
    t = T\r
    lower, upper = interval\r
    xs, ys, rows = contour_grid(function, (0, 0), 2.5)\r
    position = sympy.lambdify(t, (x_of_t, y_of_t), modules="math")\r
    f_float = float_function(function, (X, Y))\r
    gradients = [\r
        [float_function(sympy.diff(expression, variable), (X, Y)) for variable in (X, Y)]\r
        for expression in (function, constraint)\r
    ]\r
    low, high = float(sympy.N(lower)), float(sympy.N(upper))\r
    curve_points = [position(low + (high - low) * index / 240) for index in range(241)]\r
    positions = []\r
    for index in range(divisions + 1):\r
        # Exact parameter values, so 45° lands exactly on (1, 1).\r
        value = lower + (upper - lower) * sympy.Rational(index, divisions)\r
        x = float(sympy.N(x_of_t.subs(t, value)))\r
        y = float(sympy.N(y_of_t.subs(t, value)))\r
        positions.append(\r
            {\r
                "point": [round(x, 6), round(y, 6)],\r
                "value": round(f_float(x, y), 6),\r
                "gradF": [round(partial(x, y), 6) for partial in gradients[0]],\r
                "gradG": [round(partial(x, y), 6) for partial in gradients[1]],\r
            }\r
        )\r
    return {\r
        "ok": True,\r
        "operation": "constraintPicture",\r
        "x": xs,\r
        "y": ys,\r
        "f": rows,\r
        "curve": {"x": [round(p[0], 6) for p in curve_points], "y": [round(p[1], 6) for p in curve_points]},\r
        "positions": positions,\r
    }\r
`,"./python/mathlab/parsing.py":`"""Reading the student's input: translate textbook notation, then parse safely.\r
\r
Students write math many ways: x², √x, |x|, π, 2·x, log_2(x), sin⁻¹... All of\r
it is translated to plain text first. Only then is the text checked against a\r
short list of safe characters, because SymPy's parse_expr runs its input as\r
Python. Letters other than the variables are constants, like a, b, c in\r
a x^2 + b x + c.\r
"""\r
\r
import math\r
import re\r
import string\r
\r
import sympy\r
from sympy.parsing.sympy_parser import (\r
    _token_splittable,\r
    convert_xor,\r
    function_exponentiation,\r
    implicit_application,\r
    implicit_multiplication,\r
    parse_expr,\r
    split_symbols_custom,\r
    standard_transformations,\r
)\r
\r
from mathlab.expressions import X, InputError\r
\r
MAX_INPUT_LENGTH = 200\r
# Exact numbers with more digits than this are refused; SymPy would take\r
# minutes or hours to build them.\r
MAX_EXACT_DIGITS = 100_000\r
\r
# After translation, only these characters may remain. Without quotes,\r
# brackets, underscores, or = signs, input cannot reach anything in Python\r
# except SymPy's math functions.\r
ALLOWED_CHARACTERS = re.compile(r"[A-Za-z0-9\\s+\\-*/^().,!]*")\r
\r
GREEK_LETTERS = {\r
    "α": "alpha",\r
    "θ": "theta",\r
    "φ": "phi",\r
    "ϕ": "phi",\r
    "ω": "omega",\r
    "λ": "lamda",  # SymPy's spelling, since lambda is a Python keyword.\r
    "μ": "mu",\r
    "σ": "sigma",\r
    "τ": "tau",\r
    "ρ": "rho",\r
    "δ": "delta",\r
    "ε": "epsilon",\r
    "ψ": "psi",\r
    "ξ": "xi",\r
    "η": "eta",\r
    "κ": "kappa",\r
    "ν": "nu",\r
}\r
\r
# Symbols to plain text. Spaces keep names apart: 2π becomes 2 pi.\r
SYMBOL_TRANSLATIONS = {\r
    "π": " pi ",\r
    "∞": " oo ",\r
    "√": " sqrt ",\r
    "∛": " cbrt ",\r
    "Γ": " gamma ",\r
    "·": "*",\r
    "⋅": "*",\r
    "×": "*",\r
    "∗": "*",\r
    "÷": "/",\r
    "∕": "/",\r
    "−": "-",\r
    "–": "-",\r
    "—": "-",\r
    "[": "(",\r
    "]": ")",\r
    "{": "(",\r
    "}": ")",\r
    **{letter: f" {name} " for letter, name in GREEK_LETTERS.items()},\r
}\r
\r
SUPERSCRIPTS = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺", "0123456789-+")\r
SUPERSCRIPT_RUN = re.compile("[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+")\r
\r
\r
def log_base(base):\r
    return lambda argument: sympy.log(argument, base)\r
\r
\r
# Names students use that SymPy spells differently. Everything else, such as\r
# sec, sinh, sqrt, cbrt, exp, floor, erf, and gamma, comes from SymPy itself.\r
FUNCTION_ALIASES = {\r
    "ln": sympy.log,\r
    "log10": log_base(10),\r
    "log2": log_base(2),\r
    "arcsin": sympy.asin,\r
    "arccos": sympy.acos,\r
    "arctan": sympy.atan,\r
    "arcsec": sympy.asec,\r
    "arccsc": sympy.acsc,\r
    "arccot": sympy.acot,\r
    "arcsinh": sympy.asinh,\r
    "arccosh": sympy.acosh,\r
    "arctanh": sympy.atanh,\r
    "abs": sympy.Abs,\r
    "sgn": sympy.sign,\r
    "ceil": sympy.ceiling,\r
}\r
\r
# Every function name a student might type, for spotting typos like sinx.\r
FUNCTION_NAMES = sorted(\r
    {\r
        *FUNCTION_ALIASES,\r
        *"sin cos tan sec csc cot sinh cosh tanh sech csch coth".split(),\r
        *"asin acos atan asec acsc acot asinh acosh atanh log exp sqrt cbrt".split(),\r
        *"floor ceiling sign erf gamma factorial".split(),\r
    },\r
    key=len,\r
    reverse=True,\r
)\r
\r
# Letters stand for constants (every letter except e, which is Euler's number).\r
CONSTANT_NAMES = [letter for letter in string.ascii_letters if letter not in "eE"] + sorted(\r
    set(GREEK_LETTERS.values())\r
)\r
\r
NAMES = {\r
    "e": sympy.E,\r
    "E": sympy.E,\r
    "pi": sympy.pi,\r
    **FUNCTION_ALIASES,\r
    **{name: sympy.Symbol(name, real=True) for name in CONSTANT_NAMES},\r
}\r
\r
\r
def splittable(name):\r
    """Whether to split a run of letters like xy into x*y. Runs that start with a\r
    function name, like sinx, are kept whole so they can be reported as typos."""\r
    if any(name.startswith(function) for function in FUNCTION_NAMES):\r
        return False\r
    return _token_splittable(name)\r
\r
\r
TRANSFORMATIONS = standard_transformations + (\r
    split_symbols_custom(splittable),\r
    implicit_multiplication,\r
    implicit_application,\r
    function_exponentiation,\r
    convert_xor,\r
)\r
\r
# Textbook notation like sin^2(x), which means (sin(x))^2.\r
FUNCTION_POWER = re.compile(r"\\b(sin|cos|tan|sec|csc|cot|sinh|cosh|tanh|ln|log)\\^(\\d+)\\s*\\(")\r
# log_2(x) or log_b(x): a logarithm with a base.\r
LOG_WITH_BASE = re.compile(r"\\blog_([0-9]+|[A-Za-z])\\s*\\(")\r
\r
\r
def find_closing_parenthesis(text, open_index):\r
    depth = 0\r
    for index in range(open_index, len(text)):\r
        if text[index] == "(":\r
            depth += 1\r
        elif text[index] == ")":\r
            depth -= 1\r
            if depth == 0:\r
                return index\r
    return None\r
\r
\r
def rewrite_function_powers(text):\r
    """Rewrite sin^2(x) as (sin(x))^2, which SymPy can parse."""\r
    while match := FUNCTION_POWER.search(text):\r
        open_index = match.end() - 1\r
        close_index = find_closing_parenthesis(text, open_index)\r
        if close_index is None:\r
            break  # Unbalanced parentheses; the parser reports the error.\r
        name, power = match.group(1), match.group(2)\r
        argument = text[open_index : close_index + 1]\r
        text = f"{text[: match.start()]}({name}{argument})^{power}{text[close_index + 1 :]}"\r
    return text\r
\r
\r
def rewrite_log_bases(text):\r
    """Rewrite log_2(x) as log(x, 2)."""\r
    while match := LOG_WITH_BASE.search(text):\r
        open_index = match.end() - 1\r
        close_index = find_closing_parenthesis(text, open_index)\r
        if close_index is None:\r
            break\r
        argument = text[open_index + 1 : close_index]\r
        text = f"{text[: match.start()]}log({argument}, {match.group(1)}){text[close_index + 1 :]}"\r
    return text\r
\r
\r
def rewrite_absolute_bars(text):\r
    """Rewrite |x| as abs(x). A bar opens a new absolute value at the start, after\r
    an operator or another bar; otherwise it closes the innermost one."""\r
    result = []\r
    depth = 0\r
    for index, character in enumerate(text):\r
        if character != "|":\r
            result.append(character)\r
            continue\r
        previous = text[:index].rstrip()[-1:]\r
        if depth == 0 or previous in ("", "(", "+", "-", "*", "/", "^", ",", "|"):\r
            result.append("abs(")\r
            depth += 1\r
        else:\r
            result.append(")")\r
            depth -= 1\r
    if depth != 0:\r
        raise InputError("The absolute value bars | | don't pair up.")\r
    return "".join(result)\r
\r
\r
# √ or ∛ directly before one number or letter applies to just that, as in\r
# √x · sin(x). Before a parenthesis it applies to the whole parenthesis.\r
ROOT_OF_ONE_SYMBOL = re.compile(r"([√∛])\\s*(\\d+(?:\\.\\d+)?|[A-Za-zπα-ω])")\r
\r
\r
def translate_notation(text):\r
    """Turn textbook notation into text the parser reads."""\r
    text = ROOT_OF_ONE_SYMBOL.sub(lambda match: f"{match.group(1)}({match.group(2)})", text)\r
    for symbol, replacement in SYMBOL_TRANSLATIONS.items():\r
        text = text.replace(symbol, replacement)\r
    text = SUPERSCRIPT_RUN.sub(lambda run: f"^({run.group().translate(SUPERSCRIPTS)})", text)\r
    text = rewrite_absolute_bars(text)\r
    text = rewrite_log_bases(text)\r
    return rewrite_function_powers(text)\r
\r
\r
def has_enormous_number(expression):\r
    """True if computing expression exactly would build a gigantic number, like\r
    9^9^9^9, which would freeze SymPy. expression must be unevaluated."""\r
    if any(has_enormous_number(argument) for argument in expression.args):\r
        return True\r
    if not isinstance(expression, sympy.Pow) or expression.free_symbols:\r
        return False\r
    base, exponent = expression.args\r
    try:\r
        # Inner powers were checked above, so these are safe to approximate.\r
        base_size = abs(float(base.evalf(15)))\r
        exponent_size = abs(float(exponent.evalf(15)))\r
    except (TypeError, ValueError):  # Not a real number, such as a complex power.\r
        return False\r
    if base_size in (0.0, 1.0):\r
        return False\r
    digits = exponent_size * abs(math.log10(base_size))\r
    return digits > MAX_EXACT_DIGITS\r
\r
\r
def typo_suggestion(name):\r
    """For a run of letters like sinx, suggest sin(x)."""\r
    for function in FUNCTION_NAMES:\r
        if name.startswith(function) and len(name) > len(function):\r
            return f" Did you mean {function}({name[len(function):]})?"\r
    return " Use one letter per constant, or put * between letters."\r
\r
\r
def parse_function(text, variables=(X,)):\r
    """Parse the student's function. Letters other than the variables are constants."""\r
    description, example = {\r
        2: ("x and y", "x^2 y + sin(x y)"),\r
        3: ("x, y, and z", "x y z^2"),\r
    }.get(len(variables), ("x", "x^2 sin(x)"))\r
    text = text.strip()\r
    if not text:\r
        raise InputError(f"Type a function of {description}, such as {example}.")\r
    if len(text) > MAX_INPUT_LENGTH:\r
        raise InputError(f"That expression is too long (the limit is {MAX_INPUT_LENGTH} characters).")\r
    text = translate_notation(text)\r
    unknown_characters = sorted({character for character in text if not ALLOWED_CHARACTERS.fullmatch(character)})\r
    if unknown_characters:\r
        raise InputError(f"These characters can't be used here: {' '.join(unknown_characters)}")\r
    local_names = {**NAMES, **{variable.name: variable for variable in variables}}\r
    try:\r
        # Read it first without computing anything, to catch enormous numbers.\r
        unevaluated = parse_expr(text, local_dict=local_names, transformations=TRANSFORMATIONS, evaluate=False)\r
        if has_enormous_number(unevaluated):\r
            raise InputError("That contains a number too large to compute exactly, such as 9^9^9.")\r
        function = parse_expr(text, local_dict=local_names, transformations=TRANSFORMATIONS)\r
    except InputError:\r
        raise\r
    except Exception as error:  # The parser raises many error types for bad syntax.\r
        raise InputError("Couldn't read that expression. Check the parentheses and operators.") from error\r
    if not isinstance(function, sympy.Expr):\r
        raise InputError(f"That isn't a function. Try something like {example}.")\r
    for symbol in function.free_symbols:\r
        if symbol.name not in local_names:\r
            raise InputError(f"I don't know \\"{symbol.name}\\".{typo_suggestion(symbol.name)}")\r
    if function.has(sympy.zoo, sympy.nan, sympy.oo, -sympy.oo):\r
        raise InputError("That expression is undefined, for example because it divides by zero.")\r
    return function\r
\r
\r
def constants_in(function, variables):\r
    """The letters in function other than its variables, sorted by name."""\r
    return sorted(function.free_symbols - set(variables), key=lambda symbol: symbol.name)\r
`,"./python/mathlab/planes.py":`"""Lines and planes in space: the plane through three points, from a normal\r
vector made by the cross product, and the line through two of them."""\r
\r
import sympy\r
\r
from mathlab.expressions import X, Y, Z, InputError, factor_latex, to_latex\r
from mathlab.parsing import parse_function\r
from mathlab.steps import make_step, separate\r
from mathlab.vectors import vector_latex\r
\r
POINT_NAMES = ("P", "Q", "R")\r
\r
\r
def parse_point3(coordinates, name):\r
    """A point's three coordinates, each a number like 2, -1/2, or sqrt(3)."""\r
    if not isinstance(coordinates, list) or len(coordinates) != 3:\r
        raise InputError(f"Enter three coordinates for {name}.")\r
    values = []\r
    for text in coordinates:\r
        if not isinstance(text, str) or not text.strip():\r
            raise InputError(f"Fill in every coordinate of {name}.")\r
        value = parse_function(text, variables=())\r
        if value.free_symbols:\r
            raise InputError(f"The coordinates of {name} must be numbers, like 2, -1/2, or sqrt(3).")\r
        values.append(value)\r
    return sympy.Matrix(values)\r
\r
\r
def parse_points(points):\r
    if not isinstance(points, list) or len(points) != 3:\r
        raise InputError("Enter three points, P, Q, and R.")\r
    return [parse_point3(point, name) for point, name in zip(points, POINT_NAMES)]\r
\r
\r
def point_latex(point):\r
    return f"({', '.join(to_latex(coordinate) for coordinate in point)})"\r
\r
\r
def signed_sum(terms):\r
    """Terms (coefficient, body) as LaTeX like 6x - 10y + 7z: zero terms are\r
    left out, a coefficient of 1 isn't written, and minus signs go between."""\r
    parts = []\r
    for coefficient, body in terms:\r
        coefficient = sympy.simplify(coefficient)\r
        if coefficient == 0:\r
            continue\r
        negative = coefficient.could_extract_minus_sign()\r
        size = -coefficient if negative else coefficient\r
        written = body if size == 1 and body else f"{factor_latex(size)}{body}"\r
        if not parts:\r
            parts.append(f"-{written}" if negative else written)\r
        else:\r
            parts.append(f" - {written}" if negative else f" + {written}")\r
    return "".join(parts) or "0"\r
\r
\r
def tidy(coefficients):\r
    """The plane's coefficients a, b, c, d scaled to small whole numbers when\r
    they are rational, with the first nonzero of a, b, c positive. Returns\r
    the new coefficients and the number they were divided by."""\r
    divisor = sympy.Integer(1)\r
    if all(value.is_rational for value in coefficients):\r
        denominators = sympy.ilcm(*[sympy.fraction(value)[1] for value in coefficients])\r
        whole = [value * denominators for value in coefficients]\r
        # The 0 lets a plane with one nonzero number, like 4z = 0, have a gcd too.\r
        common = sympy.igcd(0, *[int(value) for value in whole if value != 0])\r
        divisor = sympy.Rational(common, denominators)\r
    leading = next(value for value in coefficients[:3] if value != 0)\r
    if leading.could_extract_minus_sign():\r
        divisor = -divisor\r
    return [sympy.simplify(value / divisor) for value in coefficients], divisor\r
\r
\r
def plane_equation_latex(a, b, c, d):\r
    return rf"{signed_sum([(a, 'x'), (b, 'y'), (c, 'z')])} = {to_latex(d)}"\r
\r
\r
def vectors_step(p, q, r):\r
    def difference(name, point):\r
        written = ", ".join(\r
            rf"{to_latex(end)} - {factor_latex(start)}" for end, start in zip(point, p)\r
        )\r
        return (\r
            rf"\\overrightarrow{{P{name}}} = {name} - P = \\langle {written} \\rangle = "\r
            rf"{vector_latex(point - p)}"\r
        )\r
\r
    return make_step(\r
        "Two vectors in the plane",\r
        r"Arrows from $P$ to the other two points lie in the plane. Subtract coordinates: "\r
        r"$\\overrightarrow{PQ} = Q - P$ and $\\overrightarrow{PR} = R - P$.",\r
        [separate(difference("Q", q), difference("R", r))],\r
    )\r
\r
\r
def normal_step(pq, pr):\r
    normal = pq.cross(pr)\r
    written = ", ".join(\r
        rf"{factor_latex(pq[i])} \\cdot {factor_latex(pr[j])} - {factor_latex(pq[j])} \\cdot {factor_latex(pr[i])}"\r
        for i, j in [(1, 2), (2, 0), (0, 1)]\r
    )\r
    step = make_step(\r
        "Normal vector from three points",\r
        r"The cross product is perpendicular to both arrows, so it is perpendicular to the plane: "\r
        r"a normal vector $\\mathbf{n} = \\overrightarrow{PQ} \\times \\overrightarrow{PR}$.",\r
        [\r
            r"\\mathbf{n}",\r
            r"\\begin{vmatrix} \\mathbf{i} & \\mathbf{j} & \\mathbf{k} \\\\ "\r
            + " & ".join(to_latex(component) for component in pq)\r
            + r" \\\\ "\r
            + " & ".join(to_latex(component) for component in pr)\r
            + r" \\end{vmatrix}",\r
            rf"\\left\\langle {written} \\right\\rangle",\r
            vector_latex(normal),\r
        ],\r
    )\r
    return normal, step\r
\r
\r
def point_normal_steps(normal, p):\r
    a, b, c = normal\r
    d = sympy.simplify(normal.dot(p))\r
    point_normal = signed_sum(\r
        [\r
            (a, rf"\\left({to_latex(X - p[0])}\\right)"),\r
            (b, rf"\\left({to_latex(Y - p[1])}\\right)"),\r
            (c, rf"\\left({to_latex(Z - p[2])}\\right)"),\r
        ]\r
    )\r
    steps = [\r
        make_step(\r
            "Point-normal equation",\r
            r"A point $(x, y, z)$ is on the plane exactly when the arrow from $P$ to it is perpendicular "\r
            r"to $\\mathbf{n}$: $\\mathbf{n} \\cdot \\langle x - x_0, y - y_0, z - z_0 \\rangle = 0$, with "\r
            r"$P = (x_0, y_0, z_0)$.",\r
            [f"{point_normal} = 0"],\r
        ),\r
        make_step(\r
            "Expand the equation",\r
            r"Multiply out and move the constants to the right: $ax + by + cz = d$, where "\r
            r"$d = \\mathbf{n} \\cdot P$.",\r
            [plane_equation_latex(a, b, c, d)],\r
        ),\r
    ]\r
    (a2, b2, c2, d2), divisor = tidy([a, b, c, d])\r
    if divisor != 1:\r
        steps.append(\r
            make_step(\r
                "Divide by a common factor",\r
                rf"Divide both sides by \${to_latex(divisor)}$. Any nonzero multiple of a normal vector is "\r
                r"also a normal vector, so this is the same plane, with smaller numbers.",\r
                [plane_equation_latex(a2, b2, c2, d2)],\r
            )\r
        )\r
    return (a2, b2, c2, d2), steps\r
\r
\r
def line_coordinates(p, pq):\r
    """Each coordinate of P + t PQ in textbook order, like 3 - 4t."""\r
    return [signed_sum([(start, ""), (step, "t")]) for start, step in zip(p, pq)]\r
\r
\r
def line_step(p, pq):\r
    x, y, z = line_coordinates(p, pq)\r
    return make_step(\r
        "Line through P and Q",\r
        r"A line is a point plus multiples of a direction: start at $P$ and move along "\r
        r"$\\overrightarrow{PQ}$, so $t = 0$ gives $P$ and $t = 1$ gives $Q$.",\r
        [\r
            separate(\r
                rf"\\mathbf{{r}}(t) = {vector_latex(p)} + t\\,{vector_latex(pq)}",\r
                rf"x = {x}, \\quad y = {y}, \\quad z = {z}",\r
            )\r
        ],\r
    )\r
\r
\r
def plane_check(coefficients, points):\r
    """Each typed point, put into the final equation, must give d: computed\r
    from the points themselves, not from the steps that built the equation."""\r
    a, b, c, d = coefficients\r
    substitutions = []\r
    for name, point in zip(POINT_NAMES, points):\r
        value = sympy.simplify(a * point[0] + b * point[1] + c * point[2])\r
        if sympy.simplify(value - d) != 0:\r
            return {\r
                "status": "failed",\r
                "detail": f"{name} doesn't satisfy the equation. Treat this answer with caution.",\r
            }\r
        substituted = signed_sum(\r
            [\r
                (a, rf"\\left({to_latex(point[0])}\\right)"),\r
                (b, rf"\\left({to_latex(point[1])}\\right)"),\r
                (c, rf"\\left({to_latex(point[2])}\\right)"),\r
            ]\r
        )\r
        substitutions.append(rf"\${name}$: \${substituted} = {to_latex(value)}$")\r
    return {\r
        "status": "verified",\r
        "detail": f"All three points satisfy \${plane_equation_latex(a, b, c, d)}$. "\r
        + "; ".join(substitutions)\r
        + ".",\r
    }\r
\r
\r
def analyze_plane(points):\r
    p, q, r = parse_points(points)\r
    pq, pr = q - p, r - p\r
    normal, normal_part = normal_step(pq, pr)\r
    if normal == sympy.zeros(3, 1):\r
        raise InputError(\r
            "The three points lie on one line, so they don't pick out a single plane: every plane "\r
            "containing that line passes through them. Move one point off the line."\r
        )\r
    coefficients, equation_steps = point_normal_steps(normal, p)\r
    a, b, c, d = coefficients\r
    return {\r
        "ok": True,\r
        "operation": "plane",\r
        "pointsLatex": ", \\\\quad ".join(\r
            f"{name} = {point_latex(point)}" for name, point in zip(POINT_NAMES, (p, q, r))\r
        ),\r
        "results": [\r
            {"label": "Normal vector", "latex": rf"\\mathbf{{n}} = {vector_latex(normal)}"},\r
            {"label": "Plane through P, Q, R", "latex": plane_equation_latex(a, b, c, d)},\r
            {\r
                "label": "Line through P and Q",\r
                "latex": rf"\\mathbf{{r}}(t) = \\langle {', '.join(line_coordinates(p, pq))} \\rangle",\r
            },\r
        ],\r
        "checks": [{"label": "Plane", "check": plane_check(coefficients, (p, q, r))}],\r
        "steps": [vectors_step(p, q, r), normal_part, *equation_steps, line_step(p, pq)],\r
        "picture": {\r
            "points": [[float(coordinate) for coordinate in point] for point in (p, q, r)],\r
            "normal": [float(component) for component in (a, b, c)],\r
        },\r
    }\r
`,"./python/mathlab/polar.py":`"""Double integrals in polar coordinates: x = r cos θ, y = r sin θ, and\r
dA = r dr dθ, for disks, rings, and sectors, whose bounds in r and θ are\r
constants or simple. Green's theorem uses the same change for polar regions."""\r
\r
import math\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.antiderivatives import NoAntiderivative\r
from mathlab.checks import numeric_function, plot_value\r
from mathlab.double import GRID_SIZE, OUTLINE_POINTS, iterated_integral, numerical_check\r
from mathlab.expressions import R, THETA, X, Y, InputError, factor_latex, to_latex\r
from mathlab.numerical import iterated_value, no_formula_step, numerical_answer_check, shown\r
from mathlab.parsing import constants_in\r
from mathlab.progress import report\r
from mathlab.steps import make_step\r
\r
\r
def change_to_polar(function, written):\r
    """function(x, y) dA as an integrand in r and θ, with the step showing it.\r
    written is how the step's first line shows the function."""\r
    substituted = sympy.simplify(function.subs({X: R * sympy.cos(THETA), Y: R * sympy.sin(THETA)}, simultaneous=True))\r
    integrand = sympy.simplify(substituted * R)\r
    step = make_step(\r
        "Change to polar coordinates",\r
        r"Write $x = r\\cos\\theta$ and $y = r\\sin\\theta$, and replace $dA$ by $r\\,dr\\,d\\theta$: "\r
        r"a small polar box has sides $dr$ and $r\\,d\\theta$ (an arc of a circle of radius $r$), "\r
        r"as in cylindrical coordinates.",\r
        [\r
            rf"{written}\\, dA",\r
            rf"{factor_latex(substituted)} \\cdot r\\, dr\\, d\\theta",\r
            rf"{to_latex(integrand)}\\, dr\\, d\\theta",\r
        ],\r
    )\r
    return integrand, step\r
\r
\r
def polar_graph(function, region):\r
    """The surface over a box around the region, which points are in it, and\r
    its outline, in (x, y) coordinates, as for a double integral in x and y."""\r
    lower, upper = (numeric_function(bound, (THETA,)) for bound in region["inner"])\r
    a, b = (float(bound) for bound in region["outer"])\r
    angles = [a + (b - a) * index / (OUTLINE_POINTS - 1) for index in range(OUTLINE_POINTS)]\r
    radii = [\r
        [plot_value(lambda angle=angle, bound=bound: bound(mpmath.mpf(angle))) for angle in angles]\r
        for bound in (lower, upper)\r
    ]\r
    if any(radius is None for edge in radii for radius in edge):\r
        raise InputError("The bounds for r aren't defined for every θ in the region.")\r
    # Along the inner edge, back along the outer edge, and closed.\r
    path = [*zip(radii[0], angles), *zip(reversed(radii[1]), reversed(angles)), (radii[0][0], angles[0])]\r
    outline = {\r
        "x": [radius * math.cos(angle) for radius, angle in path],\r
        "y": [radius * math.sin(angle) for radius, angle in path],\r
    }\r
    reach = max(max(radii[1]), 0.25) * 1.1\r
\r
    def grid():\r
        step = 2 * reach / (GRID_SIZE - 1)\r
        return [round(-reach + step * index, 6) for index in range(GRID_SIZE)]\r
\r
    def in_region(x, y):\r
        radius = math.hypot(x, y)\r
        # The point's angle, taken in [a, a + 2π).\r
        angle = a + (math.atan2(y, x) - a) % (2 * math.pi)\r
        if angle > b + 1e-9:\r
            return False\r
        low, high = (plot_value(lambda bound=bound: bound(mpmath.mpf(angle))) for bound in (lower, upper))\r
        return low is not None and high is not None and low - 1e-9 <= radius <= high + 1e-9\r
\r
    as_numeric = numeric_function(function, (X, Y))\r
    xs = ys = grid()\r
    z = [[plot_value(lambda x=x, y=y: as_numeric(mpmath.mpf(x), mpmath.mpf(y))) for x in xs] for y in ys]\r
    region_mask = [[in_region(x, y) for x in xs] for y in ys]\r
    return {"x": xs, "y": ys, "z": z, "region": region_mask, "outline": outline}\r
\r
\r
def polar_double_integral(function, inner_texts, outer_texts):\r
    """∬_R f dA with R given in polar coordinates: r between bounds that may\r
    use θ, and θ between two numbers."""\r
    # Imported here because green imports this module.\r
    from mathlab.green import region_from\r
\r
    constants = constants_in(function, (X, Y))\r
    if constants:\r
        names = ", ".join(str(constant) for constant in constants)\r
        raise InputError(\r
            f"A double integral needs a function of x and y alone, so its answer is a number. Remove {names}."\r
        )\r
    region = region_from(\r
        {\r
            "regionKind": "polar",\r
            "innerLower": inner_texts[0],\r
            "innerUpper": inner_texts[1],\r
            "lower": outer_texts[0],\r
            "upper": outer_texts[1],\r
        }\r
    )\r
    inner, outer = region["inner"], region["outer"]\r
    graph = polar_graph(function, region)\r
    integrand, change = change_to_polar(function, to_latex(function))\r
    iterated = to_latex(sympy.Integral(integrand, (R, *inner), (THETA, *outer)))\r
    shown_function = rf"\\left({to_latex(function)}\\right)" if function.is_Add else to_latex(function)\r
    double = rf"\\iint_R {shown_function}\\, dA"\r
    written = f"{double} = {iterated}"\r
    try:\r
        _, steps, value = iterated_integral(integrand, R, THETA, inner, outer, written=double)\r
    except NoAntiderivative as failure:\r
        report("No formula was found, so integrating numerically…")\r
        value = iterated_value(integrand, (R, THETA), (inner, outer))\r
        return {\r
            "ok": True,\r
            "operation": "double",\r
            "equationLatex": rf"{written} \\approx {shown(value)}",\r
            "check": numerical_answer_check(value, "the same method with twice as many points"),\r
            "steps": [change, no_formula_step(failure.function, failure.variable)],\r
            "stepsNote": None,\r
            "graph": graph,\r
        }\r
    equation = f"{written} = {to_latex(value)}"\r
    if not value.is_Rational:\r
        equation += rf" \\approx {mpmath.nstr(mpmath.mpf(str(sympy.N(value, 15))), 6)}"\r
    return {\r
        "ok": True,\r
        "operation": "double",\r
        "equationLatex": equation,\r
        "check": numerical_check(integrand, R, THETA, inner, outer, value),\r
        "steps": [change, *steps],\r
        "stepsNote": None,\r
        "graph": graph,\r
    }\r
`,"./python/mathlab/practice.py":`"""Practice problems for the lessons, and checking a student's answer.\r
\r
A problem is built from its lesson and a seed. Checking rebuilds the same\r
problem from the seed, so the expected answer never has to leave Python.\r
"""\r
\r
import functools\r
import random\r
\r
import sympy\r
\r
from mathlab.change_of_variables import solve_change, solve_for_xy\r
from mathlab.checks import agree_numerically\r
from mathlab.curves import arc_length, area, build_curve, slope_steps\r
from mathlab.curl_div import divergence, solve_curl_divergence\r
from mathlab.divergence_theorem import triple_side\r
from mathlab.derivative_steps import Differentiation, derivative_with_steps\r
from mathlab.directional import solve_directional\r
from mathlab.double import iterated_integral\r
from mathlab.equation_answers import (\r
    parallel,\r
    parse_line_answer,\r
    parse_plane_answer,\r
    parse_vector_answer,\r
    plane_latex,\r
    same_line,\r
    same_plane,\r
)\r
from mathlab.expressions import PHI, THETA, R, T, U, V, X, Y, Z, InputError, factor_latex, to_latex\r
from mathlab.green import make_region, solve_green\r
from mathlab.latex_input import latex_to_text\r
from mathlab.line_integrals import solve_line_integral\r
from mathlab.optimize import solve_critical, solve_lagrange\r
from mathlab.parsing import parse_function\r
from mathlab.planes import (\r
    line_coordinates,\r
    line_step,\r
    normal_step,\r
    plane_equation_latex,\r
    point_latex,\r
    point_normal_steps,\r
    signed_sum,\r
    vectors_step,\r
)\r
from mathlab.polar import change_to_polar\r
from mathlab.steps import make_step, separate\r
from mathlab.space_curves import (\r
    build_space_curve,\r
    curvature_steps,\r
    magnitude,\r
    simplified,\r
    velocity_steps,\r
)\r
from mathlab.surfaces import solve_surface\r
from mathlab.tangent import solve_graph\r
from mathlab.triple import COORDINATE_SYSTEMS, ORDERS, change_coordinates, iterated_triple_integral\r
from mathlab.vectors import (\r
    angle_result,\r
    cross_product_step,\r
    dot_product_step,\r
    length,\r
    length_step,\r
    parallelogram_step,\r
    products_latex,\r
    projection_results,\r
    vector_latex,\r
)\r
\r
# Answers within this relative distance count as correct, so a decimal with\r
# four significant digits is accepted for an answer like arccos(1/3).\r
DECIMAL_TOLERANCE = 5e-4\r
\r
\r
class Problem:\r
    def __init__(self, prompt, expected, variables, steps, kind="value"):\r
        self.prompt = prompt  # Text with inline LaTeX between $ signs.\r
        # The exact answer: a SymPy expression, or for a "line" its (point,\r
        # direction), for a "plane" its (normal, d), or for a "vector" a\r
        # 3 by 1 matrix. A "direction" is a vector where any nonzero multiple counts.\r
        self.expected = expected\r
        self.variables = variables  # Variables the answer may contain.\r
        self.steps = steps  # How to get the answer.\r
        self.kind = kind\r
        # For multiple choice: each choice as LaTeX, and which one is right.\r
        self.choices = None\r
        self.correct_choice = None\r
        # For the exam's graph questions: a picture with the prompt, and one\r
        # for each choice, as numbers for the page to draw.\r
        self.figure = None\r
        self.choice_figures = None\r
\r
\r
# What the answer box says before it, for answers that aren't one number.\r
ANSWER_LABELS = {"line": "The line is:", "plane": "The plane is:"}\r
\r
\r
def nonzero_vector(rng):\r
    while True:\r
        vector = sympy.Matrix([rng.randint(-5, 5) for _ in range(3)])\r
        if vector != sympy.zeros(3, 1):\r
            return vector\r
\r
\r
# How to type a vector answer, said in each prompt that asks for one.\r
VECTOR_FORMAT = r"Type it as $\\langle a, b, c \\rangle$ or $(a, b, c)$."\r
# Vectors with whole-number lengths, so their unit vectors are plain fractions.\r
WHOLE_LENGTH_VECTORS = [(2, -1, 2), (1, 2, 2), (2, 3, 6), (1, 4, 8), (4, 4, 7), (2, 6, 9)]\r
# The unknown component in "find c so the vectors are perpendicular".\r
C = sympy.Symbol("c")\r
\r
\r
def vectors_text(a, b):\r
    return rf"$\\mathbf{{a}} = {vector_latex(a)}$ and $\\mathbf{{b}} = {vector_latex(b)}$"\r
\r
\r
def vector_projection_problem(a, b):\r
    """proj_b a, as in Stewart 12.3: ⟨3, 4, 0⟩ onto ⟨1, 0, 1⟩ is ⟨3/2, 0, 3/2⟩."""\r
    _, projection, step = projection_results(a, b, a.dot(b))\r
    return Problem(\r
        rf"Find the vector projection $\\operatorname{{proj}}_{{\\mathbf{{b}}}} \\mathbf{{a}}$ for "\r
        rf"{vectors_text(a, b)}. {VECTOR_FORMAT}",\r
        projection.applyfunc(sympy.simplify),\r
        (),\r
        [dot_product_step(a, b), length_step(b, "b"), step],\r
        kind="vector",\r
    )\r
\r
\r
def unit_vector_problem(a):\r
    """The unit vector along a: ⟨2, -1, 2⟩ gives ⟨2/3, -1/3, 2/3⟩."""\r
    size = length(a)\r
    unit = (a / size).applyfunc(sympy.simplify)\r
    step = make_step(\r
        "Divide by the length",\r
        r"A unit vector has length 1. Dividing $\\mathbf{a}$ by its own length keeps its "\r
        r"direction and makes its length 1: $\\mathbf{u} = \\frac{\\mathbf{a}}{|\\mathbf{a}|}$.",\r
        [r"\\mathbf{u}", rf"\\frac{{1}}{{{to_latex(size)}}} {vector_latex(a)}", vector_latex(unit)],\r
    )\r
    return Problem(\r
        rf"Find the unit vector in the direction of $\\mathbf{{a}} = {vector_latex(a)}$. {VECTOR_FORMAT}",\r
        unit,\r
        (),\r
        [length_step(a, "a"), step],\r
        kind="vector",\r
    )\r
\r
\r
def perpendicular_problem(a, b):\r
    """The c that makes a (which contains c) perpendicular to b: ⟨1, c, 2⟩ and\r
    ⟨3, -1, 4⟩ need 3 - c + 8 = 0, so c = 11."""\r
    product = sympy.expand(a.dot(b))\r
    value = sympy.solve(product, C)[0]\r
    steps = [\r
        make_step(\r
            "Perpendicular means a dot product of 0",\r
            r"Two vectors are perpendicular exactly when $\\mathbf{a} \\cdot \\mathbf{b} = 0$, so "\r
            r"multiply matching components, add, and set the sum equal to 0.",\r
            [r"\\mathbf{a} \\cdot \\mathbf{b}", products_latex(a, b), to_latex(product), "0"],\r
        ),\r
        make_step(\r
            "Solve for the unknown component",\r
            r"The dot product is a number times $c$ plus a number, so solve for $c$.",\r
            ["c", to_latex(value)],\r
        ),\r
    ]\r
    return Problem(\r
        rf"Find the number $c$ for which {vectors_text(a, b)} are perpendicular.",\r
        value,\r
        (),\r
        steps,\r
    )\r
\r
\r
def work_problem(force, start, end):\r
    """The work done by a constant force along a straight move: F = ⟨2, 3, 1⟩\r
    from (0, 0, 0) to (4, 1, 2) does W = 8 + 3 + 2 = 13."""\r
    displacement = end - start\r
    work = force.dot(displacement)\r
    steps = [\r
        make_step(\r
            "Displacement vector",\r
            r"The object moves along the arrow from where it starts, $P$, to where it ends, $Q$: "\r
            r"$\\mathbf{D} = Q - P$, one coordinate at a time.",\r
            [r"\\mathbf{D}", rf"{point_latex(end)} - {point_latex(start)}", vector_latex(displacement)],\r
        ),\r
        make_step(\r
            "Work as a dot product",\r
            r"Only the part of the force along the motion does work, and the dot product measures "\r
            r"exactly that: $W = \\mathbf{F} \\cdot \\mathbf{D} = F_1 D_1 + F_2 D_2 + F_3 D_3$.",\r
            ["W", products_latex(force, displacement), to_latex(work)],\r
        ),\r
    ]\r
    return Problem(\r
        rf"A constant force $\\mathbf{{F}} = {vector_latex(force)}$ moves an object in a straight "\r
        rf"line from \${point_latex(start)}$ to \${point_latex(end)}$. Find the work done by $\\mathbf{{F}}$.",\r
        work,\r
        (),\r
        steps,\r
    )\r
\r
\r
def small_point(rng):\r
    return sympy.Matrix([rng.randint(-3, 3) for _ in range(3)])\r
\r
\r
def vector_problem(rng):\r
    """One of the vector exercises of Stewart 12.2 and 12.3: a dot product, a\r
    length, an angle, a scalar or vector projection, a unit vector, a\r
    component that makes two vectors perpendicular, or the work done by a force."""\r
    kind = rng.choice(\r
        ["dot", "length", "angle", "component", "projection", "unit", "perpendicular", "work"]\r
    )\r
    if kind == "unit":\r
        components = list(rng.choice(WHOLE_LENGTH_VECTORS))\r
        rng.shuffle(components)\r
        return unit_vector_problem(sympy.Matrix([value * rng.choice([1, -1]) for value in components]))\r
    if kind == "perpendicular":\r
        index = rng.randrange(3)\r
        a = nonzero_vector(rng)\r
        b = nonzero_vector(rng)\r
        while b[index] == 0:\r
            b = nonzero_vector(rng)\r
        a[index] = C\r
        return perpendicular_problem(a, b)\r
    if kind == "work":\r
        start = small_point(rng)\r
        end = small_point(rng)\r
        while end == start:\r
            end = small_point(rng)\r
        return work_problem(nonzero_vector(rng), start, end)\r
    a, b = nonzero_vector(rng), nonzero_vector(rng)\r
    if kind == "projection":\r
        return vector_projection_problem(a, b)\r
    dot = a.dot(b)\r
    vectors = vectors_text(a, b)\r
    if kind == "dot":\r
        return Problem(\r
            rf"Find $\\mathbf{{a}} \\cdot \\mathbf{{b}}$ for {vectors}.", dot, (), [dot_product_step(a, b)]\r
        )\r
    if kind == "length":\r
        return Problem(rf"Find $|\\mathbf{{a}}|$ for {vectors}.", length(a), (), [length_step(a, "a")])\r
    if kind == "angle":\r
        angle, step = angle_result(a, b, dot)\r
        return Problem(\r
            rf"Find the angle $\\theta$ between {vectors}, in radians (exact, or a decimal "\r
            r"with four significant digits).",\r
            angle,\r
            (),\r
            [dot_product_step(a, b), step],\r
        )\r
    scalar, _, step = projection_results(a, b, dot)\r
    return Problem(\r
        rf"Find the scalar projection $\\operatorname{{comp}}_{{\\mathbf{{b}}}} \\mathbf{{a}}$ for {vectors}.",\r
        scalar,\r
        (),\r
        [dot_product_step(a, b), length_step(b, "b"), step],\r
    )\r
\r
def partial_step(function, variable, variables, name="f"):\r
    """∂(function)/∂(variable) as one step, with the rules it used inside it."""\r
    derivative, steps, _ = derivative_with_steps(function, Differentiation(variable, partial=True), variables)\r
    others = [to_latex(other) for other in variables if other != variable]\r
    held = " and ".join(f"\${other}$" for other in others)\r
    step = make_step(\r
        f"Partial derivative in {to_latex(variable)}",\r
        rf"Treat {held} as constants and differentiate in \${to_latex(variable)}$.",\r
        [rf"{name}_{{{to_latex(variable)}}}", to_latex(derivative)],\r
        steps,\r
    )\r
    return derivative, step\r
\r
\r
def second_partial_problem(function, first, second):\r
    """f_{first second} = (f_first)_second: f = x³y² gives f_xy = 6x²y."""\r
    first_derivative, first_step = partial_step(function, first, (X, Y))\r
    second_derivative, steps, _ = derivative_with_steps(\r
        first_derivative, Differentiation(second, partial=True), (X, Y)\r
    )\r
    name = f"f_{{{to_latex(first)}{to_latex(second)}}}"\r
    again = make_step(\r
        "Differentiate again",\r
        rf"\${name}$ means differentiate $f_{{{to_latex(first)}}}$ again, now in \${to_latex(second)}$, "\r
        r"treating the other variable as a constant.",\r
        [name, to_latex(second_derivative)],\r
        steps,\r
    )\r
    return Problem(\r
        rf"Find \${name}$ for $f(x, y) = {to_latex(function)}$.",\r
        second_derivative,\r
        (X, Y),\r
        [first_step, again],\r
    )\r
\r
\r
def partial_at_point_problem(function, variable, point):\r
    """A partial derivative's value at a point: f = x²y + 3xy³ has\r
    f_x = 2xy + 3y³, so f_x(1, 2) = 28."""\r
    derivative, step = partial_step(function, variable, (X, Y))\r
    value = sympy.simplify(derivative.subs({X: point[0], Y: point[1]}))\r
    name = rf"f_{{{to_latex(variable)}}}({to_latex(point[0])}, {to_latex(point[1])})"\r
    at = make_step(\r
        "Partial derivative at the point",\r
        r"Put the point's coordinates into the partial derivative.",\r
        [name, to_latex(value)],\r
    )\r
    return Problem(\r
        rf"Find \${name}$ for $f(x, y) = {to_latex(function)}$.",\r
        value,\r
        (),\r
        [step, at],\r
    )\r
\r
\r
def implicit_problem(F, right, variable):\r
    """∂z/∂x (or ∂z/∂y) when F(x, y, z) = right defines z: for\r
    x³ + y³ + z³ + 6xyz = 1, ∂z/∂x = -(x² + 2yz)/(z² + 2xy)."""\r
    level = F - right\r
    derivative, variable_step = partial_step(level, variable, (X, Y, Z), "F")\r
    z_derivative, z_step = partial_step(level, Z, (X, Y, Z), "F")\r
    value = sympy.simplify(-derivative / z_derivative)\r
    v = to_latex(variable)\r
    formula = make_step(\r
        "Implicit differentiation",\r
        rf"Moving along the surface keeps $F$ constant, so $F_{v} + F_z \\frac{{\\partial z}}{{\\partial {v}}} = 0$, "\r
        rf"which gives $\\frac{{\\partial z}}{{\\partial {v}}} = -\\frac{{F_{v}}}{{F_z}}$.",\r
        [\r
            rf"\\frac{{\\partial z}}{{\\partial {v}}}",\r
            rf"-\\frac{{{to_latex(derivative)}}}{{{to_latex(z_derivative)}}}",\r
            to_latex(value),\r
        ],\r
    )\r
    return Problem(\r
        rf"Find $\\frac{{\\partial z}}{{\\partial {v}}}$ if $z$ is defined implicitly as a function of $x$ and "\r
        rf"$y$ by \${to_latex(F)} = {to_latex(right)}$.",\r
        value,\r
        (X, Y, Z),\r
        [variable_step, z_step, formula],\r
    )\r
\r
\r
def three_variable_problem(function, variable):\r
    """A partial derivative of f(x, y, z): f = xy²z³ gives f_z = 3xy²z²."""\r
    derivative, steps, _ = derivative_with_steps(function, Differentiation(variable, partial=True), (X, Y, Z))\r
    return Problem(\r
        rf"Find $\\frac{{\\partial f}}{{\\partial {to_latex(variable)}}}$ for $f(x, y, z) = {to_latex(function)}$.",\r
        derivative,\r
        (X, Y, Z),\r
        steps,\r
    )\r
\r
\r
def partial_derivative_problem(rng):\r
    """One of the partial derivative exercises of Stewart 14.3: a first\r
    partial, a second partial, a partial at a point, ∂z/∂x by implicit\r
    differentiation, or a partial of a function of three variables."""\r
    c = rng.choice([2, 3, 4, 5])\r
    m = rng.choice([2, 3])\r
    n = rng.choice([1, 2, 3])\r
    kind = rng.choice(["first", "first", "second", "point", "implicit", "three"])\r
    if kind == "implicit":\r
        F, right = rng.choice(\r
            [\r
                (X**3 + Y**3 + Z**3 + 6 * X * Y * Z, 1),\r
                (X**2 + 2 * Y**2 + 3 * Z**2, 1),\r
                (sympy.exp(Z) - X * Y * Z, 0),\r
                (Y * Z + X * sympy.log(Y) - Z**2, 0),\r
            ]\r
        )\r
        return implicit_problem(F, sympy.Integer(right), rng.choice([X, Y]))\r
    if kind == "three":\r
        function = rng.choice(\r
            [\r
                X * Y**2 * Z**3,\r
                sympy.exp(X * Y * Z),\r
                X * sympy.sin(Y * Z),\r
                sympy.log(X + 2 * Y + 3 * Z),\r
                X**2 * Y * Z + Y * Z**3,\r
            ]\r
        )\r
        return three_variable_problem(function, rng.choice([X, Y, Z]))\r
    if kind == "second":\r
        function = rng.choice(\r
            [X**3 * Y**2, X**m * Y**n + c * X * Y, sympy.sin(c * X * Y), sympy.exp(c * X) * Y**2, X * sympy.exp(c * Y)]\r
        )\r
        first, second = rng.choice([(X, X), (Y, Y), (X, Y)])\r
        return second_partial_problem(function, first, second)\r
    if kind == "point":\r
        function = rng.choice([X**2 * Y + 3 * X * Y**3, c * X**m * Y**n, X * sympy.exp(Y), sympy.log(X**2 + Y**2)])\r
        point = (sympy.Integer(rng.choice([1, 2])), sympy.Integer(rng.choice([0, 1, 2])))\r
        if function == sympy.log(X**2 + Y**2) and point == (0, 0):\r
            point = (sympy.Integer(1), sympy.Integer(1))\r
        return partial_at_point_problem(function, rng.choice([X, Y]), point)\r
    function = rng.choice(\r
        [\r
            c * X**m * Y**n,\r
            sympy.sin(c * X * Y),\r
            sympy.exp(c * X) * sympy.cos(Y),\r
            sympy.log(X**2 + c * Y**2),\r
            X**m * sympy.exp(c * Y),\r
            (X + c * Y) ** m,\r
            X / (Y + c),\r
            X**m * Y + c * X * Y**n,\r
        ]\r
    )\r
    variable = rng.choice([X, Y])\r
    d = Differentiation(variable, partial=True)\r
    derivative, steps, _ = derivative_with_steps(function, d, (X, Y))\r
    return Problem(\r
        rf"Find $\\frac{{\\partial f}}{{\\partial {variable}}}$ for $f(x, y) = {to_latex(function)}$.",\r
        derivative,\r
        (X, Y),\r
        steps,\r
    )\r
\r
def double_integral_problem(rng):\r
    """An iterated integral over a rectangle, or over a region with a curved or\r
    slanted edge, with an exact answer."""\r
    c = rng.choice([1, 2, 3])\r
    kind = rng.choice(["rectangle", "rectangle", "separable", "region"])\r
    if kind == "rectangle":\r
        function = rng.choice([c * X * Y**2, X**2 + c * Y, c * X**2 * Y, X + c * Y, X * Y + c])\r
        inside, outside = rng.choice([(Y, X), (X, Y)])\r
        low = rng.choice([0, 1])\r
        inner_bounds = (low, low + rng.choice([1, 2]))\r
        outer_bounds = (0, rng.choice([1, 2, 3]))\r
    elif kind == "separable":\r
        function, inside, outside, inner_bounds, outer_bounds = rng.choice(\r
            [\r
                (sympy.sin(X) * sympy.cos(Y), Y, X, (0, sympy.pi / 2), (0, sympy.pi)),\r
                (sympy.exp(X + Y), Y, X, (0, 1), (0, c)),\r
                (X * sympy.exp(Y), X, Y, (0, 2), (0, 1)),\r
            ]\r
        )\r
    else:\r
        inside, outside = rng.choice([(Y, X), (X, Y)])\r
        function = rng.choice([X * Y, X + Y, c * outside, inside**2 + c])\r
        inner_bounds = rng.choice([(0, outside), (outside**2, outside), (0, c * outside)])\r
        outer_bounds = (0, 1) if inner_bounds[0] != 0 else (0, rng.choice([1, 2]))\r
    # Exact SymPy numbers, as the Solver's bounds are.\r
    inner_bounds, outer_bounds = (tuple(map(sympy.sympify, bounds)) for bounds in (inner_bounds, outer_bounds))\r
    iterated, steps, value = iterated_integral(function, inside, outside, inner_bounds, outer_bounds)\r
    return Problem(rf"Evaluate \${iterated}$.", value, (), steps)\r
\r
\r
# Sectors as θ ranges, and how a problem describes each one.\r
POLAR_SECTORS = (\r
    ((0, sympy.pi / 2), "in the first quadrant"),\r
    ((0, sympy.pi), r"above the $x$-axis ($y \\ge 0$)"),\r
    ((sympy.pi / 2, sympy.pi), "in the second quadrant"),\r
    ((0, 2 * sympy.pi), None),\r
)\r
\r
\r
# Linear changes of variables u = ax + by, v = cx + dy, none with Jacobian 0.\r
LINEAR_CHANGES = ((1, -1, 1, 1), (1, 1, 1, -1), (1, -1, 1, 2), (1, 2, 2, 1), (2, 1, 1, 1))\r
\r
\r
def change_of_variables_problem(rng):\r
    """∬ f dA over a parallelogram bounded by four lines, which u and v make a\r
    rectangle, as in Stewart's exercises, with an exact answer."""\r
    a, b, c, d = rng.choice(LINEAR_CHANGES)\r
    u_of, v_of = a * X + b * Y, c * X + d * Y\r
    u_low, v_low = rng.choice([0, 1]), rng.choice([0, 1, 2])\r
    u_high, v_high = u_low + rng.choice([1, 2]), v_low + rng.choice([1, 2])\r
    # f is written in x and y the way the problem gives it, like (x - y)(x + 2y).\r
    in_uv = rng.choice([sympy.Integer(1), U, V, U * V, U**2])\r
    function = in_uv.subs({U: u_of, V: v_of}, simultaneous=True)\r
    x_of, y_of, solve_step = solve_for_xy(u_of, v_of)\r
    u_bounds = (sympy.Integer(u_low), sympy.Integer(u_high))\r
    v_bounds = (sympy.Integer(v_low), sympy.Integer(v_high))\r
    response, value = solve_change(function, x_of, y_of, solve_step, U, V, u_bounds, v_bounds)\r
    shown_function = rf"\\left({to_latex(function)}\\right)" if function.is_Add else to_latex(function)\r
    u_line, v_line = to_latex(u_of), to_latex(v_of)\r
    return Problem(\r
        rf"Evaluate $\\iint_R {shown_function}\\, dA$, where $R$ is the parallelogram bounded by the lines "\r
        rf"\${u_line} = {u_low}$, \${u_line} = {u_high}$, \${v_line} = {v_low}$, and \${v_line} = {v_high}$. "\r
        rf"Use $u = {u_line}$ and $v = {v_line}$.",\r
        value,\r
        (),\r
        response["steps"],\r
    )\r
\r
\r
def polar_double_problem(rng):\r
    """∬ f dA over a disk, a ring, or part of one, where polar coordinates\r
    make the bounds constants, with an exact answer."""\r
    function = rng.choice([sympy.Integer(1), X**2 + Y**2, sympy.sqrt(X**2 + Y**2), Y, X**2, sympy.exp(X**2 + Y**2)])\r
    inner, outer = rng.choice([(0, 1), (0, 2), (1, 2), (1, 3), (0, 3)])\r
    (start, end), where = rng.choice(POLAR_SECTORS)\r
    if inner == 0:\r
        region = rf"the disk $x^2 + y^2 \\le {outer**2}$"\r
    else:\r
        region = rf"the ring \${inner**2} \\le x^2 + y^2 \\le {outer**2}$"\r
    if where is not None:\r
        region = f"the part of {region.removeprefix('the ')} {where}"\r
    integrand, change = change_to_polar(function, to_latex(function))\r
    shown_function = rf"\\left({to_latex(function)}\\right)" if function.is_Add else to_latex(function)\r
    double = rf"\\iint_R {shown_function}\\, dA"\r
    _, steps, value = iterated_integral(\r
        integrand,\r
        R,\r
        THETA,\r
        (sympy.Integer(inner), sympy.Integer(outer)),\r
        (sympy.sympify(start), sympy.sympify(end)),\r
        written=double,\r
    )\r
    return Problem(rf"Evaluate \${double}$, where $R$ is {region}.", value, (), [change, *steps])\r
\r
\r
def triple_integral_problem(rng):\r
    """An iterated triple integral over a box, a tetrahedron, or the solid under\r
    a slanted plane, with an exact answer."""\r
    c = rng.choice([1, 2, 3])\r
    variables = ORDERS[rng.choice(sorted(ORDERS))]\r
    inner, middle, outer = variables\r
    kind = rng.choice(["box", "box", "tetrahedron", "under a plane"])\r
    if kind == "box":\r
        function = rng.choice([c * X * Y * Z, X + Y + Z, X**2 * Z + c * Y, c * X * Y**2, Y * Z + c])\r
        lows = [rng.choice([0, 1]) for _ in variables]\r
        bounds = [(low, low + rng.choice([1, 2])) for low in lows]\r
    elif kind == "tetrahedron":\r
        # The solid with inner + middle + outer ≤ size in the first octant.\r
        size = rng.choice([1, 2])\r
        function = rng.choice([sympy.Integer(1), X, Y, Z, c * X * Y])\r
        bounds = [(0, size - outer - middle), (0, size - outer), (0, size)]\r
    else:\r
        # Below the plane inner = middle + outer, over a rectangle.\r
        function = rng.choice([sympy.Integer(1), c * inner, middle + outer])\r
        bounds = [(0, middle + outer), (0, rng.choice([1, 2])), (0, rng.choice([1, 2]))]\r
    # Exact SymPy numbers, as the Solver's bounds are.\r
    bounds = [tuple(map(sympy.sympify, pair)) for pair in bounds]\r
    iterated, steps, (_, _, value) = iterated_triple_integral(function, variables, bounds)\r
    return Problem(rf"Evaluate \${iterated}$.", value, (), steps)\r
\r
\r
def curve_problem(rng):\r
    """The slope of a parametric curve at a point, the area inside a polar\r
    curve, or an arc length built so that its integral has an exact value."""\r
    c = rng.choice([1, 2, 3])\r
    pi = sympy.pi\r
    kind = rng.choice(["slope", "polar area", "arc length"])\r
    if kind == "slope":\r
        x, y, at = rng.choice(\r
            [\r
                (T**2, T**3 - 3 * T, rng.choice([1, 2, sympy.sqrt(3)])),\r
                (T**2 + c * T, T**3, rng.choice([1, 2])),\r
                (c * sympy.cos(T), c * sympy.sin(T), rng.choice([pi / 6, pi / 4, pi / 3])),\r
                (T - sympy.sin(T), 1 - sympy.cos(T), rng.choice([pi / 2, pi / 3, 2 * pi / 3])),\r
                (sympy.exp(T), sympy.exp(c * T), rng.choice([0, 1])),\r
            ]\r
        )\r
        curve = build_curve("parametric", x, y, None, (at, at), at)\r
        steps, _ = slope_steps(curve)\r
        dx0, dy0 = (derivative.subs(T, at) for derivative in (curve["dxdt"], curve["dydt"]))\r
        # The slope's step and the step at the point; d²y/dx² isn't asked for.\r
        return Problem(\r
            rf"Find $\\frac{{dy}}{{dx}}$ for $x = {to_latex(x)}$, $y = {to_latex(y)}$ at "\r
            rf"$t = {to_latex(at)}$.",\r
            sympy.simplify(dy0 / dx0),\r
            (),\r
            [steps[0], steps[-1]],\r
        )\r
    if kind == "polar area":\r
        r, low, high, region = rng.choice(\r
            [\r
                (sympy.Integer(c), 0, pi / 2, "the quarter disk"),\r
                (c * sympy.cos(THETA), -pi / 2, pi / 2, "the circle"),\r
                (1 + sympy.cos(THETA), 0, 2 * pi, "the cardioid"),\r
                (sympy.cos(2 * THETA), -pi / 4, pi / 4, "one loop of the rose"),\r
                (sympy.sin(3 * THETA), 0, pi / 3, "one loop of the rose"),\r
            ]\r
        )\r
        curve = build_curve("polar", r * sympy.cos(THETA), r * sympy.sin(THETA), r, (low, high))\r
        step, _, _, value = area(curve)\r
        return Problem(\r
            rf"Find the area of {region} $r = {to_latex(r)}$, "\r
            rf"\${to_latex(low)} \\le \\theta \\le {to_latex(high)}$.",\r
            value,\r
            (),\r
            [step],\r
        )\r
    kind, x, y, r, low, high = rng.choice(\r
        [\r
            ("parametric", c * sympy.cos(T), c * sympy.sin(T), None, 0, pi),\r
            ("parametric", c * (T - sympy.sin(T)), c * (1 - sympy.cos(T)), None, 0, 2 * pi),\r
            ("parametric", T**2, 2 * T**3 / 3, None, 0, 1),\r
            ("polar", None, None, c * (1 + sympy.cos(THETA)), 0, 2 * pi),\r
        ]\r
    )\r
    if kind == "polar":\r
        x, y = r * sympy.cos(THETA), r * sympy.sin(THETA)\r
        description = rf"$r = {to_latex(r)}$, \${to_latex(low)} \\le \\theta \\le {to_latex(high)}$"\r
    else:\r
        description = (\r
            rf"$x = {to_latex(x)}$, $y = {to_latex(y)}$, \${to_latex(low)} \\le t \\le {to_latex(high)}$"\r
        )\r
    curve = build_curve(kind, x, y, r, (sympy.sympify(low), sympy.sympify(high)))\r
    step, _, _, value = arc_length(curve)\r
    return Problem(rf"Find the length of the curve {description}.", value, (), [step])\r
\r
\r
def curve_text(x, y, z):\r
    return rf"$\\mathbf{{r}}(t) = {vector_latex((x, y, z))}$"\r
\r
\r
def at_moment(curve, at):\r
    """The position, velocity, and acceleration at t = at, simplified."""\r
    return tuple(simplified(curve[key].subs(T, at)) for key in ("position", "velocity", "acceleration"))\r
\r
\r
def tangent_line_problem(x, y, z, at):\r
    """The tangent line at t = at: ⟨t², 2t, t³⟩ at t = 1 gives\r
    (1, 2, 1) + t⟨2, 2, 3⟩."""\r
    curve = build_space_curve(x, y, z, (at, at), at)\r
    (velocity_step, _), _ = velocity_steps(curve)\r
    point, direction, _ = at_moment(curve, at)\r
    at_latex = to_latex(at)\r
    steps = [\r
        velocity_step,\r
        make_step(\r
            "Point and direction at the moment",\r
            rf"Put $t = {at_latex}$ into $\\mathbf{{r}}(t)$ for the point the line goes through, and "\r
            r"into $\\mathbf{r}'(t)$ for its direction: the tangent line points the way the curve is "\r
            r"moving there.",\r
            [\r
                separate(\r
                    rf"\\mathbf{{r}}({at_latex}) = {vector_latex(point)}",\r
                    rf"\\mathbf{{r}}'({at_latex}) = {vector_latex(direction)}",\r
                )\r
            ],\r
        ),\r
        make_step(\r
            "Tangent line to a curve",\r
            r"A line is a point plus multiples of a direction: $\\mathbf{L}(t) = \\mathbf{r}(a) + t\\,\\mathbf{r}'(a)$.",\r
            [line_latex(point, direction)],\r
        ),\r
    ]\r
    return Problem(\r
        rf"Find the tangent line to {curve_text(x, y, z)} at $t = {at_latex}$.",\r
        (point, direction),\r
        (),\r
        steps,\r
        kind="line",\r
    )\r
\r
\r
def position_problem(acceleration, initial_velocity, initial_position, at):\r
    """The position at t = at from the acceleration and the starting velocity\r
    and position: a = ⟨2, 6t, 0⟩, v(0) = ⟨1, 0, 1⟩, r(0) = 0 give\r
    r(t) = ⟨t² + t, t³, t⟩, so r(2) = ⟨6, 8, 2⟩."""\r
    velocity = initial_velocity + acceleration.applyfunc(lambda part: sympy.integrate(part, (T, 0, T)))\r
    position = initial_position + velocity.applyfunc(lambda part: sympy.integrate(part, (T, 0, T)))\r
    value = position.subs(T, at)\r
    at_latex = to_latex(at)\r
    steps = [\r
        make_step(\r
            "Velocity from acceleration",\r
            r"Velocity is the antiderivative of acceleration, one component at a time. Each component "\r
            r"gets a constant, and $\\mathbf{v}(0)$ fixes them: $\\mathbf{v}(t) = \\mathbf{v}(0) + "\r
            r"\\int_0^t \\mathbf{a}(s)\\,ds$.",\r
            [rf"\\mathbf{{v}}(t) = {vector_latex(velocity)}"],\r
        ),\r
        make_step(\r
            "Position from velocity",\r
            r"Position is the antiderivative of velocity, the same way, with $\\mathbf{r}(0)$ fixing "\r
            r"the constants: $\\mathbf{r}(t) = \\mathbf{r}(0) + \\int_0^t \\mathbf{v}(s)\\,ds$.",\r
            [rf"\\mathbf{{r}}(t) = {vector_latex(position)}"],\r
        ),\r
        make_step(\r
            "Position at the moment",\r
            rf"Put $t = {at_latex}$ into $\\mathbf{{r}}(t)$.",\r
            [rf"\\mathbf{{r}}({at_latex})", vector_latex(value)],\r
        ),\r
    ]\r
    return Problem(\r
        rf"A particle has acceleration $\\mathbf{{a}}(t) = {vector_latex(acceleration)}$, initial velocity "\r
        rf"$\\mathbf{{v}}(0) = {vector_latex(initial_velocity)}$, and initial position "\r
        rf"$\\mathbf{{r}}(0) = {vector_latex(initial_position)}$. Find its position at $t = {at_latex}$. "\r
        rf"{VECTOR_FORMAT}",\r
        value,\r
        (),\r
        steps,\r
        kind="vector",\r
    )\r
\r
\r
def unit_tangent_problem(x, y, z, at):\r
    """T at t = at: ⟨3t, 4 sin t, 4 cos t⟩ at t = 0 has r'(0) = ⟨3, 4, 0⟩ of\r
    length 5, so T(0) = ⟨3/5, 4/5, 0⟩."""\r
    curve = build_space_curve(x, y, z, (at, at), at)\r
    (velocity_step, _), _ = velocity_steps(curve)\r
    _, velocity, _ = at_moment(curve, at)\r
    speed = magnitude(velocity)\r
    tangent = simplified(velocity / speed)\r
    at_latex = to_latex(at)\r
    steps = [\r
        velocity_step,\r
        make_step(\r
            "Unit tangent vector",\r
            r"Divide the velocity by its length, which keeps its direction and makes its length 1: "\r
            r"$\\mathbf{T} = \\frac{\\mathbf{r}'}{|\\mathbf{r}'|}$.",\r
            [\r
                separate(\r
                    rf"\\mathbf{{r}}'({at_latex}) = {vector_latex(velocity)}, \\quad "\r
                    rf"|\\mathbf{{r}}'({at_latex})| = {to_latex(speed)}",\r
                    rf"\\mathbf{{T}}({at_latex}) = {vector_latex(tangent)}",\r
                )\r
            ],\r
        ),\r
    ]\r
    return Problem(\r
        rf"Find the unit tangent vector $\\mathbf{{T}}$ of {curve_text(x, y, z)} at $t = {at_latex}$. {VECTOR_FORMAT}",\r
        tangent,\r
        (),\r
        steps,\r
        kind="vector",\r
    )\r
\r
\r
def acceleration_part_problem(x, y, z, at, part):\r
    """The tangential or normal component of acceleration at t = at:\r
    ⟨3t, 4t, t²⟩ at t = 6 has a_T = 24/13 and a_N = 10/13."""\r
    curve = build_space_curve(x, y, z, (at, at), at)\r
    _, velocity, acceleration = at_moment(curve, at)\r
    speed = magnitude(velocity)\r
    at_latex = to_latex(at)\r
    moment = make_step(\r
        "Velocity and acceleration at the moment",\r
        rf"Differentiate $\\mathbf{{r}}(t)$ twice, then put in $t = {at_latex}$.",\r
        [\r
            separate(\r
                rf"\\mathbf{{r}}'({at_latex}) = {vector_latex(velocity)}, \\quad |\\mathbf{{r}}'({at_latex})| = {to_latex(speed)}",\r
                rf"\\mathbf{{r}}''({at_latex}) = {vector_latex(acceleration)}",\r
            )\r
        ],\r
    )\r
    if part == "tangential":\r
        value = sympy.radsimp(velocity.dot(acceleration) / speed)\r
        part_step = make_step(\r
            "Tangential component of acceleration",\r
            r"The part of the acceleration along the motion speeds the particle up or slows it down: "\r
            r"$a_T = \\frac{\\mathbf{r}' \\cdot \\mathbf{r}''}{|\\mathbf{r}'|}$, the scalar projection of "\r
            r"$\\mathbf{r}''$ onto $\\mathbf{r}'$.",\r
            [\r
                "a_T",\r
                rf"\\frac{{{products_latex(velocity, acceleration)}}}{{{to_latex(speed)}}}",\r
                to_latex(value),\r
            ],\r
        )\r
        name = r"tangential component $a_T$"\r
    else:\r
        cross = simplified(velocity.cross(acceleration))\r
        value = sympy.radsimp(magnitude(cross) / speed)\r
        part_step = make_step(\r
            "Normal component of acceleration",\r
            r"The part of the acceleration across the motion turns the particle: "\r
            r"$a_N = \\frac{|\\mathbf{r}' \\times \\mathbf{r}''|}{|\\mathbf{r}'|}$, since the cross "\r
            r"product keeps only that part.",\r
            [\r
                "a_N",\r
                rf"\\frac{{|{vector_latex(cross)}|}}{{{to_latex(speed)}}}",\r
                to_latex(value),\r
            ],\r
        )\r
        name = r"normal component $a_N$"\r
    return Problem(\r
        rf"Find the {name} of the acceleration of {curve_text(x, y, z)} at $t = {at_latex}$.",\r
        value,\r
        (),\r
        [moment, part_step],\r
    )\r
\r
\r
def space_curve_problem(rng):\r
    """One of the space curve exercises of Stewart 13.1 to 13.4: the speed,\r
    an arc length, or the curvature, as before, or a tangent line, the\r
    position from the acceleration, the unit tangent, or a component of\r
    the acceleration."""\r
    pi = sympy.pi\r
    a, b = rng.choice([(3, 4), (4, 3), (1, 1), (5, 12)])\r
    helix = (a * sympy.cos(T), a * sympy.sin(T), b * T)\r
    kind = rng.choice(\r
        ["speed", "arc length", "curvature", "tangent line", "position", "unit tangent", "acceleration"]\r
    )\r
    if kind == "tangent line":\r
        (x, y, z), at = rng.choice(\r
            [\r
                ((T**2, 2 * T, T**3), rng.choice([1, 2])),\r
                ((T, T**2, T**3), rng.choice([1, -1])),\r
                ((1 + 2 * T, T**3 - T, T**3 + T), 1),\r
                ((sympy.exp(T), T, T**2), 0),\r
            ]\r
        )\r
        return tangent_line_problem(x, y, z, sympy.Integer(at))\r
    if kind == "position":\r
        choices = [sympy.Integer(0), sympy.Integer(2), 6 * T, 12 * T**2, sympy.Integer(-10)]\r
        acceleration = sympy.Matrix([rng.choice(choices) for _ in range(3)])\r
        start_velocity = sympy.Matrix([rng.randint(-2, 2) for _ in range(3)])\r
        start_position = sympy.Matrix([rng.randint(-2, 2) for _ in range(3)])\r
        return position_problem(acceleration, start_velocity, start_position, sympy.Integer(rng.choice([1, 2])))\r
    if kind == "unit tangent":\r
        (x, y, z), at = rng.choice(\r
            [\r
                ((3 * T, 4 * sympy.sin(T), 4 * sympy.cos(T)), rng.choice([0, pi / 2])),\r
                ((sympy.cos(T), sympy.sin(T), T), rng.choice([0, pi])),\r
                ((2 * T, T**2, sympy.Rational(1, 3) * T**3), rng.choice([1, 2])),\r
                ((T, T**2, T**3), 1),\r
            ]\r
        )\r
        return unit_tangent_problem(x, y, z, sympy.sympify(at))\r
    if kind == "acceleration":\r
        (x, y, z), at = rng.choice(\r
            [\r
                ((3 * T, 4 * T, T**2), rng.choice([0, 6])),\r
                ((sympy.cos(T), sympy.sin(T), T), rng.choice([0, pi / 2])),\r
                ((T, T**2, T**3), 1),\r
            ]\r
        )\r
        return acceleration_part_problem(x, y, z, sympy.sympify(at), rng.choice(["tangential", "normal"]))\r
    if kind == "speed":\r
        (x, y, z), at = rng.choice(\r
            [\r
                (helix, rng.choice([0, pi / 2, pi])),\r
                ((T, T**2, T**3), rng.choice([0, 1, 2])),\r
                ((sympy.exp(T), sympy.exp(-T), sympy.sqrt(2) * T), rng.choice([0, 1])),\r
            ]\r
        )\r
        curve = build_space_curve(x, y, z, (at, at), at)\r
        steps, _ = velocity_steps(curve)\r
        value = sympy.simplify(curve["speed"].subs(T, at))\r
        prompt = rf"Find the speed $|\\mathbf{{r}}'(t)|$ of $\\mathbf{{r}}(t) = {vector_latex((x, y, z))}$ at $t = {to_latex(at)}$."\r
        return Problem(prompt, value, (), steps)\r
    if kind == "arc length":\r
        (x, y, z), low, high = rng.choice(\r
            [\r
                (helix, 0, 2 * pi),\r
                # Speed t² + 2, a perfect square under the root. (⟨e^t, e^-t, √2 t⟩,\r
                # whose speed is e^t + e^-t, took SymPy seconds in the browser.)\r
                ((2 * T, T**2, T**3 / 3), 0, rng.choice([1, 3])),\r
                ((sympy.cos(T), sympy.sin(T), T), 0, rng.choice([pi, 2 * pi])),\r
            ]\r
        )\r
        curve = build_space_curve(x, y, z, (sympy.sympify(low), sympy.sympify(high)))\r
        step, _, _, value = arc_length(curve)\r
        prompt = (\r
            rf"Find the length of $\\mathbf{{r}}(t) = {vector_latex((x, y, z))}$ for "\r
            rf"\${to_latex(low)} \\le t \\le {to_latex(high)}$."\r
        )\r
        return Problem(prompt, value, (), [step])\r
    c = rng.choice([2, 3, 5])\r
    (x, y, z), at = rng.choice(\r
        [\r
            (helix, rng.choice([0, pi / 2])),\r
            ((c * sympy.cos(T), c * sympy.sin(T), sympy.Integer(0)), rng.choice([0, pi / 3])),\r
            ((T, T**2, T**3), 0),\r
            ((T, T**2, sympy.Integer(0)), rng.choice([0, 1])),\r
        ]\r
    )\r
    curve = build_space_curve(x, y, z, (at, at), at)\r
    steps, _ = velocity_steps(curve)\r
    step, _ = curvature_steps(curve)\r
    value = sympy.simplify(curve["curvature"].subs(T, at))\r
    prompt = rf"Find the curvature $\\kappa$ of $\\mathbf{{r}}(t) = {vector_latex((x, y, z))}$ at $t = {to_latex(at)}$."\r
    return Problem(prompt, value, (), [*steps, step])\r
\r
def coordinates_problem(rng):\r
    """A triple integral over a solid that is easy in cylindrical or spherical\r
    coordinates, described in words, with an exact answer."""\r
    pi = sympy.pi\r
    a = rng.choice([1, 2, 3])\r
    choices = [\r
        (\r
            "cylindrical",\r
            rf"the volume of the solid under the paraboloid $z = {a**2} - x^2 - y^2$ and above the "\r
            r"$xy$-plane",\r
            sympy.Integer(1),\r
            [(0, a**2 - R**2), (0, a), (0, 2 * pi)],\r
        ),\r
        (\r
            "cylindrical",\r
            rf"$\\iiint_E (x^2 + y^2)\\,dV$, where $E$ is the cylinder $x^2 + y^2 \\le {a**2}$, "\r
            r"$0 \\le z \\le 2$",\r
            X**2 + Y**2,\r
            [(0, 2), (0, a), (0, 2 * pi)],\r
        ),\r
        (\r
            "cylindrical",\r
            rf"$\\iiint_E z\\,dV$, where $E$ is the cylinder $x^2 + y^2 \\le {a**2}$, $0 \\le z \\le 3$",\r
            Z,\r
            [(0, 3), (0, a), (0, 2 * pi)],\r
        ),\r
        (\r
            "spherical",\r
            rf"the volume of the ball $x^2 + y^2 + z^2 \\le {a**2}$",\r
            sympy.Integer(1),\r
            [(0, a), (0, pi), (0, 2 * pi)],\r
        ),\r
        (\r
            "spherical",\r
            rf"the volume of the upper half of the ball $x^2 + y^2 + z^2 \\le {a**2}$",\r
            sympy.Integer(1),\r
            [(0, a), (0, pi / 2), (0, 2 * pi)],\r
        ),\r
        (\r
            "spherical",\r
            r"$\\iiint_B (x^2 + y^2 + z^2)\\,dV$, where $B$ is the unit ball $x^2 + y^2 + z^2 \\le 1$",\r
            X**2 + Y**2 + Z**2,\r
            [(0, 1), (0, pi), (0, 2 * pi)],\r
        ),\r
        (\r
            "spherical",\r
            r"the volume of the solid above the cone $z = \\sqrt{x^2 + y^2}$ and below the sphere "\r
            r"$x^2 + y^2 + z^2 = z$",\r
            sympy.Integer(1),\r
            [(0, sympy.cos(PHI)), (0, pi / 4), (0, 2 * pi)],\r
        ),\r
    ]\r
    coordinates, description, function, bounds = rng.choice(choices)\r
    system = COORDINATE_SYSTEMS[coordinates]\r
    bounds = [tuple(map(sympy.sympify, pair)) for pair in bounds]\r
    step, integrand = change_coordinates(function, system)\r
    _, steps, (_, _, value) = iterated_triple_integral(integrand, system["variables"], bounds)\r
    return Problem(rf"Use {coordinates} coordinates to find {description}.", value, (), [step, *steps])\r
\r
\r
def directional_problem(rng):\r
    """A directional derivative at a point (in the direction of a vector or an\r
    angle), or the maximum rate of change there."""\r
    c = rng.choice([1, 2, 3])\r
    function = rng.choice(\r
        [X**2 * Y + c * Y**2, X * Y**2 - c * X, c * X**2 + X * Y, X**3 - c * X * Y, Y * sympy.exp(X)]\r
    )\r
    point = (sympy.Integer(rng.choice([1, 2])), sympy.Integer(rng.choice([-1, 1, 2])))\r
    kind = rng.choice(["vector", "vector", "angle", "maximum"])\r
    if kind == "angle":\r
        angle = rng.choice([sympy.pi / 4, sympy.pi / 3, sympy.pi / 2, sympy.pi])\r
        given = ("angle", angle)\r
        vector = sympy.Matrix([sympy.cos(angle), sympy.sin(angle)])\r
        direction = rf"at angle $\\theta = {to_latex(angle)}$ from the positive $x$-axis"\r
    else:\r
        vector = sympy.Matrix(rng.choice([(3, 4), (4, -3), (1, 1), (-1, 2), (5, 12)]))\r
        given = ("vector", vector)\r
        direction = rf"in the direction of $\\mathbf{{v}} = {vector_latex(vector)}$"\r
    solved = solve_directional(function, (X, Y), point, vector, given)\r
    at = rf"({to_latex(point[0])}, {to_latex(point[1])})"\r
    if kind == "maximum":\r
        return Problem(\r
            rf"Find the maximum rate of change of $f(x, y) = {to_latex(function)}$ at \${at}$.",\r
            solved["largest"],\r
            (),\r
            # Every step but the directional derivative's own, which isn't asked for.\r
            [step for step in solved["steps"] if step["rule"] not in ("Unit vector", "Directional derivative")],\r
        )\r
    return Problem(\r
        rf"Find the directional derivative of $f(x, y) = {to_latex(function)}$ at \${at}$ {direction}.",\r
        solved["rate"],\r
        (),\r
        [step for step in solved["steps"] if step["rule"] != "Maximum rate of change"],\r
    )\r
\r
\r
def tangent_problem(rng):\r
    """The linearization of f at a point (an expression in x and y), or the\r
    linear approximation of f at a nearby point (a number)."""\r
    c = rng.choice([1, 2, 3])\r
    function = rng.choice(\r
        [X**2 + c * Y**2, X * Y + c * X, X**2 * Y - c * Y, sympy.sqrt(X**2 + Y**2), X * sympy.exp(Y)]\r
    )\r
    point = (sympy.Integer(rng.choice([1, 2])), sympy.Integer(rng.choice([0, 1, 2])))\r
    if function == sympy.sqrt(X**2 + Y**2):\r
        point = rng.choice([(sympy.Integer(3), sympy.Integer(4)), (sympy.Integer(4), sympy.Integer(3))])\r
    at = rf"({to_latex(point[0])}, {to_latex(point[1])})"\r
    if rng.choice(["linearization", "approximation"]) == "linearization":\r
        solved = solve_graph(function, point)\r
        return Problem(\r
            rf"Find the linearization $L(x, y)$ of $f(x, y) = {to_latex(function)}$ at \${at}$.",\r
            solved["plane"],\r
            (X, Y),\r
            solved["steps"],\r
        )\r
    near = (point[0] + sympy.Rational(rng.choice([1, -1]), 10), point[1] + sympy.Rational(rng.choice([1, -1]), 10))\r
    solved = solve_graph(function, point, near)\r
    there = rf"({to_latex(near[0])}, {to_latex(near[1])})"\r
    return Problem(\r
        rf"Use the linearization of $f(x, y) = {to_latex(function)}$ at \${at}$ to approximate "\r
        rf"$f{there}$.",\r
        solved["approximate"],\r
        (),\r
        # Every step but the comparison with the exact value and dz, which aren't asked for.\r
        [step for step in solved["steps"] if step["rule"] != "Differential"],\r
    )\r
\r
\r
def optimization_problem(rng):\r
    """The local maximum or minimum value of a quadratic f(x, y), or the\r
    maximum of a linear f on a circle by Lagrange multipliers (a number)."""\r
    if rng.choice(["critical", "lagrange"]) == "critical":\r
        a, b = rng.choice([-2, -1, 1, 2, 3]), rng.choice([-2, -1, 1, 2, 3])\r
        stretch = rng.choice([1, 2, 3])\r
        # Not 0: hints say "f_x = 0", which would read as giving the answer away.\r
        value = rng.choice([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5])\r
        sign = rng.choice([1, -1])\r
        function = sympy.expand(value + sign * ((X - a) ** 2 + stretch * (Y - b) ** 2))\r
        kind = "minimum" if sign > 0 else "maximum"\r
        return Problem(\r
            rf"Find the local {kind} value of $f(x, y) = {to_latex(function)}$.",\r
            sympy.Integer(value),\r
            (),\r
            solve_critical(function)["steps"],\r
        )\r
    a, b = rng.choice([(3, 4), (4, 3), (1, 1), (1, 2), (2, 1), (5, 12)])\r
    a, b = a * rng.choice([1, -1]), b * rng.choice([1, -1])\r
    radius_squared = sympy.Integer(rng.choice([1, 4, 9]))\r
    function = a * X + b * Y\r
    solved = solve_lagrange(function, X**2 + Y**2, radius_squared, (X, Y))\r
    return Problem(\r
        rf"Use Lagrange multipliers to find the maximum value of $f(x, y) = {to_latex(function)}$ on "\r
        rf"the circle $x^2 + y^2 = {to_latex(radius_squared)}$.",\r
        solved["maximum"][0],\r
        (),\r
        solved["steps"],\r
    )\r
\r
\r
def line_integral_problem(rng):\r
    """A line integral along a segment from the origin: of a function, of a\r
    field, or of a gradient field (a number)."""\r
    p, q = rng.choice([(3, 4), (4, 3), (1, 2), (2, 1), (1, 1), (2, 3)])\r
    position = sympy.Matrix([p * T, q * T])\r
    interval = (sympy.Integer(0), sympy.Integer(1))\r
    segment = rf"the line segment from $(0, 0)$ to $({p}, {q})$"\r
    kind = rng.choice(["scalar", "vector", "conservative"])\r
    if kind == "scalar":\r
        a, b = rng.choice([1, 2, 3]), rng.choice([1, 2])\r
        function = a * X + b * Y\r
        solved = solve_line_integral("scalar", position, interval, (X, Y), function)\r
        return Problem(\r
            rf"Evaluate $\\int_C ({to_latex(function)})\\, ds$, where $C$ is {segment}.",\r
            solved["value"],\r
            (),\r
            solved["steps"],\r
        )\r
    if kind == "vector":\r
        a, b = rng.choice([1, 2, 3]), rng.choice([-1, 1, 2])\r
        field = sympy.Matrix([a * Y, b * X**2])\r
    else:\r
        potential = rng.choice([X**2 * Y, X * Y**2, X * Y + X, X**2 + Y**2])\r
        field = sympy.Matrix([sympy.diff(potential, X), sympy.diff(potential, Y)])\r
    solved = solve_line_integral("vector", position, interval, (X, Y), field)\r
    return Problem(\r
        rf"Evaluate $\\int_C \\mathbf{{F}} \\cdot d\\mathbf{{r}}$ for $\\mathbf{{F}} = {vector_latex(field)}$, "\r
        rf"where $C$ is {segment}.",\r
        solved["value"],\r
        (),\r
        solved["steps"],\r
    )\r
\r
\r
def green_problem(rng):\r
    """A line integral around a rectangle or a triangle, by Green's theorem. The\r
    hints are the steps of the quick way, the double integral."""\r
    p, q = rng.choice([(1, 2), (2, 1), (2, 3), (3, 2), (1, 3), (3, 1)])\r
    a, b = rng.choice([1, 2, 3]), rng.choice([1, 2, 3])\r
    field = rng.choice(\r
        [\r
            sympy.Matrix([a * Y**2, b * X * Y]),\r
            sympy.Matrix([-a * Y, b * X]),\r
            sympy.Matrix([a * X * Y, b * X**2]),\r
            sympy.Matrix([X**2 - a * Y, b * X + Y**2]),\r
        ]\r
    )\r
    width, height = sympy.Integer(p), sympy.Integer(q)\r
    if rng.choice(["rectangle", "triangle"]) == "rectangle":\r
        region = make_region("dy dx", (sympy.Integer(0), height), (sympy.Integer(0), width))\r
        shape = rf"the rectangle with corners $(0, 0)$, $({p}, 0)$, $({p}, {q})$, and $(0, {q})$"\r
    else:\r
        region = make_region("dy dx", (sympy.Integer(0), height - height / width * X), (sympy.Integer(0), width))\r
        shape = rf"the triangle with corners $(0, 0)$, $({p}, 0)$, and $(0, {q})$"\r
    solved = solve_green(field, region)\r
    P, Q = (to_latex(component) for component in field)\r
    return Problem(\r
        rf"Use Green's theorem to evaluate $\\oint_C ({P})\\,dx + ({Q})\\,dy$, where $C$ is the boundary "\r
        rf"of {shape}, traced counterclockwise.",\r
        solved["double"],\r
        (),\r
        solved["steps"][:3],\r
    )\r
\r
\r
def curl_divergence_problem(rng):\r
    """The divergence of a field in space at a point (a number), or the\r
    divergence or curl of a field in the plane (a function of x and y)."""\r
    a, b, c = rng.choice([1, 2, 3]), rng.choice([1, 2, 3]), rng.choice([-2, -1, 1, 2])\r
    kind = rng.choice(["space", "divergence", "curl"])\r
    if kind == "space":\r
        field = sympy.Matrix([a * X**2 * Y, b * Y * Z, c * X * Z**2])\r
        solved = solve_curl_divergence(field, (X, Y, Z))\r
        point = tuple(rng.choice([-1, 1, 2]) for _ in range(3))\r
        value = solved["divergence"].subs(dict(zip((X, Y, Z), point)))\r
        return Problem(\r
            rf"Find $\\nabla \\cdot \\mathbf{{F}}$ at $({', '.join(map(str, point))})$ for "\r
            rf"$\\mathbf{{F}} = {vector_latex(field)}$.",\r
            value,\r
            (),\r
            solved["steps"][:2],\r
        )\r
    field = sympy.Matrix([a * X * Y + c * Y**2, b * X**2 - Y])\r
    solved = solve_curl_divergence(field, (X, Y))\r
    if kind == "divergence":\r
        return Problem(\r
            rf"Find $\\nabla \\cdot \\mathbf{{F}}$ for $\\mathbf{{F}} = {vector_latex(field)}$.",\r
            solved["divergence"],\r
            (X, Y),\r
            solved["steps"][:2],\r
        )\r
    return Problem(\r
        rf"For $\\mathbf{{F}} = {vector_latex(field)}$, $\\nabla \\times \\mathbf{{F}} = \\langle 0, 0, g(x, y) \\rangle$. "\r
        r"Find $g(x, y)$.",\r
        solved["curl"][2],\r
        (X, Y),\r
        [solved["steps"][0], solved["steps"][2]],\r
    )\r
\r
\r
def surface_problem(rng):\r
    """The area of a tilted plane over a rectangle, or ∬ z dS on a cylinder."""\r
    if rng.choice(["plane", "cylinder"]) == "plane":\r
        a, b = rng.choice([(1, 2), (2, 1), (2, 2), (1, 1), (2, 3)])\r
        p, q = rng.choice([1, 2, 3]), rng.choice([1, 2])\r
        position = sympy.Matrix([U, V, a * U + b * V])\r
        solved = solve_surface("area", position, (sympy.Integer(0), sympy.Integer(p)), (sympy.Integer(0), sympy.Integer(q)), None)\r
        return Problem(\r
            rf"Find the area of the part of the plane $z = {to_latex(a * X + b * Y)}$ over the rectangle "\r
            rf"$0 \\le x \\le {p}$, $0 \\le y \\le {q}$. (Use $\\mathbf{{r}}(u, v) = {vector_latex(position)}$.)",\r
            solved["value"],\r
            (),\r
            solved["steps"],\r
        )\r
    radius, height = rng.choice([1, 2, 3]), rng.choice([1, 2, 3])\r
    position = sympy.Matrix([radius * sympy.cos(V), radius * sympy.sin(V), U])\r
    solved = solve_surface("scalar", position, (sympy.Integer(0), sympy.Integer(height)), (sympy.Integer(0), 2 * sympy.pi), Z)\r
    return Problem(\r
        rf"Evaluate $\\iint_S z\\,dS$, where $S$ is the side of the cylinder $x^2 + y^2 = {radius**2}$, "\r
        rf"$0 \\le z \\le {height}$. (Use $\\mathbf{{r}}(u, v) = {vector_latex(position)}$, $0 \\le u \\le {height}$, "\r
        r"$0 \\le v \\le 2\\pi$.)",\r
        solved["value"],\r
        (),\r
        solved["steps"],\r
    )\r
\r
\r
def divergence_problem(rng):\r
    """The flux out of a box or a ball, by the divergence theorem: the hints\r
    are the divergence and the triple integral, the quick way."""\r
    if rng.choice(["box", "ball"]) == "box":\r
        a, b, c = rng.choice([1, 2]), rng.choice([1, 2, 3]), rng.choice([1, 2])\r
        field = rng.choice(\r
            [\r
                sympy.Matrix([X**2, Y**2, Z**2]),\r
                sympy.Matrix([X * Y, Y * Z, Z * X]),\r
                sympy.Matrix([2 * X, X * Y, Z]),\r
            ]\r
        )\r
        system, variables = None, (Z, Y, X)\r
        bounds = [(sympy.Integer(0), sympy.Integer(c)), (sympy.Integer(0), sympy.Integer(b)), (sympy.Integer(0), sympy.Integer(a))]\r
        solid = rf"the box $0 \\le x \\le {a}$, $0 \\le y \\le {b}$, $0 \\le z \\le {c}$"\r
    else:\r
        k, radius = rng.choice([1, 2, 3]), rng.choice([1, 2])\r
        field = sympy.Matrix([k * X, k * Y, k * Z])\r
        system = COORDINATE_SYSTEMS["spherical"]\r
        variables = system["variables"]\r
        bounds = [(sympy.Integer(0), sympy.Integer(radius)), (sympy.Integer(0), sympy.pi), (sympy.Integer(0), 2 * sympy.pi)]\r
        solid = rf"the ball $x^2 + y^2 + z^2 \\le {radius**2}$"\r
    div, div_step = divergence(field, (X, Y, Z))\r
    triple_step, _, value = triple_side(div, system, variables, bounds)\r
    return Problem(\r
        rf"Use the divergence theorem to find the flux of $\\mathbf{{F}} = {vector_latex(field)}$ out of {solid}.",\r
        value,\r
        (),\r
        [div_step, triple_step],\r
    )\r
\r
\r
def stokes_problem(rng):\r
    """The flux of a curl through a hemisphere, by Stokes' theorem: the hints\r
    are the line integral around the boundary circle, the quick way."""\r
    a, b, radius = rng.choice([1, 2, 3]), rng.choice([1, 2, 3]), rng.choice([1, 2])\r
    field = rng.choice(\r
        [\r
            sympy.Matrix([-a * Y, b * X, Z]),\r
            sympy.Matrix([-a * Y + Z, b * X, X * Y]),\r
            sympy.Matrix([-a * Y * sympy.exp(Z), b * X, sympy.sin(X * Y)]),\r
        ]\r
    )\r
    circle = sympy.Matrix([radius * sympy.cos(T), radius * sympy.sin(T), 0])\r
    solved = solve_line_integral("vector", circle, (sympy.Integer(0), 2 * sympy.pi), (X, Y, Z), field)\r
    return Problem(\r
        rf"Use Stokes' theorem to find $\\iint_S (\\nabla \\times \\mathbf{{F}}) \\cdot d\\mathbf{{S}}$ for "\r
        rf"$\\mathbf{{F}} = {vector_latex(field)}$, where $S$ is the hemisphere $x^2 + y^2 + z^2 = {radius**2}$, "\r
        r"$z \\ge 0$, with the upward normal. (Its boundary is a circle in the $xy$-plane.)",\r
        solved["value"],\r
        (),\r
        solved["steps"],\r
    )\r
\r
\r
def nonparallel_pair(rng):\r
    a, b = nonzero_vector(rng), nonzero_vector(rng)\r
    while a.cross(b) == sympy.zeros(3, 1):\r
        b = nonzero_vector(rng)  # Parallel vectors span no area.\r
    return a, b\r
\r
\r
def cross_vector_problem(a, b):\r
    """The whole a × b: ⟨1, 2, 3⟩ × ⟨4, 5, 6⟩ = ⟨-3, 6, -3⟩."""\r
    cross, step = cross_product_step(a, b)\r
    return Problem(\r
        rf"Find $\\mathbf{{a}} \\times \\mathbf{{b}}$ for {vectors_text(a, b)}. {VECTOR_FORMAT}",\r
        cross,\r
        (),\r
        [step],\r
        kind="vector",\r
    )\r
\r
\r
def perpendicular_to_both_problem(a, b):\r
    """A vector perpendicular to a and b: any nonzero multiple of a × b, like\r
    ⟨1, -1, 1⟩ (or ⟨-2, 2, -2⟩) for ⟨1, 1, 0⟩ and ⟨0, 1, 1⟩."""\r
    cross, step = cross_product_step(a, b)\r
    check = make_step(\r
        "Perpendicular to both",\r
        r"$\\mathbf{a} \\times \\mathbf{b}$ is built to be perpendicular to both vectors: its dot "\r
        r"product with each is 0. Any nonzero multiple of it is perpendicular to both too.",\r
        [r"(\\mathbf{a} \\times \\mathbf{b}) \\cdot \\mathbf{a}", products_latex(cross, a), "0"],\r
    )\r
    return Problem(\r
        rf"Find a nonzero vector perpendicular to both {vectors_text(a, b)}. Any nonzero multiple "\r
        rf"of a right answer also counts. {VECTOR_FORMAT}",\r
        cross,\r
        (),\r
        [step, check],\r
        kind="direction",\r
    )\r
\r
\r
def box_volume_problem(a, b, c):\r
    """The volume of the parallelepiped with edges a, b, c, |a · (b × c)|:\r
    2 for ⟨1, 1, 0⟩, ⟨0, 1, 1⟩, ⟨1, 0, 1⟩."""\r
    cross, cross_step = cross_product_step(b, c, ("b", "c"))\r
    triple = a.dot(cross)\r
    volume = abs(triple)\r
    steps = [\r
        cross_step,\r
        make_step(\r
            "Triple product",\r
            r"$\\mathbf{b} \\times \\mathbf{c}$ is as long as the area of the base on $\\mathbf{b}$ and "\r
            r"$\\mathbf{c}$ and points straight out of it, so its dot product with $\\mathbf{a}$ "\r
            r"multiplies that area by the box's height, up to sign.",\r
            [r"\\mathbf{a} \\cdot (\\mathbf{b} \\times \\mathbf{c})", products_latex(a, cross), to_latex(triple)],\r
        ),\r
        make_step(\r
            "Volume of the box",\r
            r"A volume isn't negative, so take the absolute value of the triple product.",\r
            ["V", rf"\\left|{to_latex(triple)}\\right|", to_latex(volume)],\r
        ),\r
    ]\r
    return Problem(\r
        rf"Find the volume of the parallelepiped (slanted box) with edges $\\mathbf{{a}} = {vector_latex(a)}$, "\r
        rf"$\\mathbf{{b}} = {vector_latex(b)}$, and $\\mathbf{{c}} = {vector_latex(c)}$.",\r
        volume,\r
        (),\r
        steps,\r
    )\r
\r
\r
def coplanar_problem(a, b, c):\r
    """The c that puts three vectors in one plane (c contains the unknown):\r
    ⟨1, 2, 3⟩, ⟨0, 1, 4⟩, ⟨2, 5, c⟩ need c - 10 = 0, so c = 10."""\r
    cross, cross_step = cross_product_step(a, b)\r
    triple = sympy.expand(c.dot(cross))\r
    value = sympy.solve(triple, C)[0]\r
    steps = [\r
        cross_step,\r
        make_step(\r
            "Coplanar means a triple product of 0",\r
            r"Three vectors lie in one plane exactly when the box they span is flat, with volume 0, "\r
            r"so set $\\mathbf{w} \\cdot (\\mathbf{a} \\times \\mathbf{b})$ equal to 0.",\r
            [r"\\mathbf{w} \\cdot (\\mathbf{a} \\times \\mathbf{b})", products_latex(c, cross), to_latex(triple), "0"],\r
        ),\r
        make_step(\r
            "Solve the equation for c",\r
            r"The triple product is a number times $c$ plus a number, so solve for $c$.",\r
            ["c", to_latex(value)],\r
        ),\r
    ]\r
    return Problem(\r
        rf"Find the number $c$ for which $\\mathbf{{a}} = {vector_latex(a)}$, $\\mathbf{{b}} = {vector_latex(b)}$, "\r
        rf"and $\\mathbf{{w}} = {vector_latex(c)}$ lie in one plane.",\r
        value,\r
        (),\r
        steps,\r
    )\r
\r
\r
def cross_product_problem(rng):\r
    """One of the cross product exercises of Stewart 12.4: a component of\r
    a × b or the whole vector, a vector perpendicular to both, the area of a\r
    parallelogram or a triangle, the volume of a box, or the c that makes\r
    three vectors coplanar."""\r
    kind = rng.choice(["component", "area", "triangle", "cross", "perpendicular", "box", "coplanar"])\r
    if kind == "box":\r
        a, b, c = nonzero_vector(rng), nonzero_vector(rng), nonzero_vector(rng)\r
        while a.dot(b.cross(c)) == 0:\r
            c = nonzero_vector(rng)  # Coplanar edges make a flat box.\r
        return box_volume_problem(a, b, c)\r
    a, b = nonparallel_pair(rng)\r
    if kind == "cross":\r
        return cross_vector_problem(a, b)\r
    if kind == "perpendicular":\r
        return perpendicular_to_both_problem(a, b)\r
    if kind == "coplanar":\r
        cross = a.cross(b)\r
        index = rng.choice([i for i in range(3) if cross[i] != 0])\r
        w = nonzero_vector(rng)\r
        w[index] = C\r
        return coplanar_problem(a, b, w)\r
    cross, cross_step = cross_product_step(a, b)\r
    vectors = vectors_text(a, b)\r
    if kind == "component":\r
        index = rng.choice([0, 1, 2])\r
        name = ("first", "second", "third")[index]\r
        return Problem(\r
            rf"Find the {name} component of $\\mathbf{{a}} \\times \\mathbf{{b}}$ for {vectors}.",\r
            cross[index],\r
            (),\r
            [cross_step],\r
        )\r
    area, area_step = parallelogram_step(cross)\r
    if kind == "area":\r
        return Problem(\r
            rf"Find the area of the parallelogram with sides {vectors}.",\r
            area,\r
            (),\r
            [cross_step, area_step],\r
        )\r
    corner = sympy.Matrix([rng.randint(-3, 3) for _ in range(3)])\r
    points = [corner, corner + a, corner + b]\r
    names = ", ".join(f"{label}{tuple(int(c) for c in point)}" for label, point in zip("PQR", points))\r
    return Problem(\r
        rf"Find the area of the triangle with vertices \${names}$. (Hint: $\\overrightarrow{{PQ}} = {vector_latex(a)}$ "\r
        rf"and $\\overrightarrow{{PR}} = {vector_latex(b)}$.)",\r
        area / 2,\r
        (),\r
        [cross_step, area_step],\r
    )\r
\r
def small_point(rng):\r
    return sympy.Matrix([rng.randint(-4, 4) for _ in range(3)])\r
\r
\r
def lines_and_planes_basics(rng):\r
    """The constant d of the plane through three points, or where the line\r
    through two points crosses the xy-plane."""\r
    p, q = small_point(rng), small_point(rng)\r
    while q == p:\r
        q = small_point(rng)\r
    if rng.choice(["plane", "line"]) == "plane":\r
        pq = q - p\r
        r = small_point(rng)\r
        while pq.cross(r - p) == sympy.zeros(3, 1):\r
            r = small_point(rng)  # Three points on one line give no single plane.\r
        normal, normal_part = normal_step(pq, r - p)\r
        (a, b, c, d), equation_steps = point_normal_steps(normal, p)\r
        left = plane_equation_latex(a, b, c, 0).removesuffix(" = 0")\r
        return Problem(\r
            rf"The plane through \${named_point('P', p)}$, \${named_point('Q', q)}$, and \${named_point('R', r)}$ has an "\r
            rf"equation of the form \${left} = d$. Find $d$.",\r
            d,\r
            (),\r
            [vectors_step(p, q, r), normal_part, *equation_steps],\r
        )\r
    # P or Q on z = 0 would give the crossing away, and equal heights would\r
    # make a line that never crosses.\r
    while p[2] == 0 or q[2] == 0 or p[2] == q[2]:\r
        p, q = small_point(rng), small_point(rng)\r
    pq = q - p\r
    t_value = -p[2] / pq[2]\r
    crossing = p + t_value * pq\r
    return Problem(\r
        rf"Where does the line through \${named_point('P', p)}$ and \${named_point('Q', q)}$ cross the $xy$-plane "\r
        r"($z = 0$)? Find the $x$-coordinate of that point.",\r
        crossing[0],\r
        (),\r
        [\r
            line_step(p, pq),\r
            make_step(\r
                "Where the line meets the plane",\r
                r"Points on the $xy$-plane have $z = 0$, so set the line's $z$-coordinate to $0$, solve "\r
                r"for $t$, and put that $t$ into $x$.",\r
                [\r
                    separate(\r
                        rf"{signed_sum([(p[2], ''), (pq[2], 't')])} = 0 \\implies t = {to_latex(t_value)}",\r
                        rf"x = {to_latex(crossing[0])}",\r
                    )\r
                ],\r
            ),\r
        ],\r
    )\r
\r
\r
def small_normal(rng):\r
    while True:\r
        normal = sympy.Matrix([rng.randint(-3, 3) for _ in range(3)])\r
        if normal != sympy.zeros(3, 1):\r
            return normal\r
\r
\r
def named_point(name, point):\r
    return rf"{name}{point_latex(point)}"\r
\r
\r
def normal_from_equation_step(normal):\r
    return make_step(\r
        "Normal vector from the equation",\r
        r"The coefficients of $x$, $y$, and $z$ in $ax + by + cz = d$ form a normal vector.",\r
        [rf"\\mathbf{{n}} = {vector_latex(normal)}"],\r
    )\r
\r
\r
def distance_to_plane_step(point, normal, d):\r
    """The lesson's formula, |a x0 + b y0 + c z0 - d| / |n|, with the numbers in."""\r
    top = sympy.Abs(normal.dot(point) - d)\r
    distance = sympy.radsimp(top / length(normal))\r
    products = " + ".join(rf"{factor_latex(k)} \\cdot {factor_latex(v)}" for k, v in zip(normal, point))\r
    squares = " + ".join(f"{factor_latex(k)}^{{2}}" for k in normal)\r
    step = make_step(\r
        "Distance from a point to a plane",\r
        r"Put the point $(x_0, y_0, z_0)$ into $ax + by + cz - d$, take the absolute value, and divide "\r
        r"by the normal's length: $D = \\frac{|a x_0 + b y_0 + c z_0 - d|}{\\sqrt{a^2 + b^2 + c^2}}$.",\r
        [\r
            "D",\r
            rf"\\frac{{\\left|{products} - {factor_latex(d)}\\right|}}{{\\sqrt{{{squares}}}}}",\r
            rf"\\frac{{{to_latex(top)}}}{{{to_latex(length(normal))}}}",\r
            to_latex(distance),\r
        ],\r
    )\r
    return distance, step\r
\r
\r
def point_plane_distance_problem(rng):\r
    normal, d = small_normal(rng), rng.randint(-6, 6)\r
    point = small_point(rng)\r
    while normal.dot(point) == d:\r
        point = small_point(rng)  # A point on the plane is at distance 0.\r
    distance, step = distance_to_plane_step(point, normal, d)\r
    return Problem(\r
        rf"Find the distance from the point \${named_point('S', point)}$ to the plane "\r
        rf"\${plane_equation_latex(*normal, d)}$.",\r
        distance,\r
        (),\r
        [normal_from_equation_step(normal), step],\r
    )\r
\r
\r
def line_meets_plane_problem(rng):\r
    normal, d = small_normal(rng), rng.randint(-6, 6)\r
    start, direction = small_point(rng), small_normal(rng)\r
    # The line must cross the plane once, and not where it starts.\r
    while normal.dot(direction) == 0 or normal.dot(start) == d:\r
        start, direction = small_point(rng), small_normal(rng)\r
    t_value = sympy.Rational(d - normal.dot(start), normal.dot(direction))\r
    meeting = start + t_value * direction\r
    x, y, z = line_coordinates(start, direction)\r
    substituted = signed_sum(\r
        [(k, rf"\\left({coordinate}\\right)") for k, coordinate in zip(normal, (x, y, z))]\r
    )\r
    return Problem(\r
        rf"Where does the line $\\mathbf{{r}}(t) = {vector_latex(start)} + t\\,{vector_latex(direction)}$ "\r
        rf"meet the plane \${plane_equation_latex(*normal, d)}$? Find the $x$-coordinate of that point.",\r
        meeting[0],\r
        (),\r
        [\r
            make_step(\r
                "Parametric equations of the line",\r
                r"Write each coordinate of $\\mathbf{r}(t) = \\mathbf{r}_0 + t\\mathbf{v}$ on its own.",\r
                [rf"x = {x}, \\quad y = {y}, \\quad z = {z}"],\r
            ),\r
            make_step(\r
                "Where the line meets the plane",\r
                r"Put the line's $x$, $y$, and $z$ into the plane's equation, solve for $t$, and put that "\r
                r"$t$ into $x$.",\r
                [\r
                    separate(\r
                        rf"{substituted} = {to_latex(d)} \\implies t = {to_latex(t_value)}",\r
                        rf"x = {to_latex(meeting[0])}",\r
                    )\r
                ],\r
            ),\r
        ],\r
    )\r
\r
\r
def distance_to_plane_through_points_problem(rng):\r
    p, q = small_point(rng), small_point(rng)\r
    while q == p:\r
        q = small_point(rng)\r
    r = small_point(rng)\r
    while (q - p).cross(r - p) == sympy.zeros(3, 1):\r
        r = small_point(rng)  # Three points on one line give no single plane.\r
    normal, normal_part = normal_step(q - p, r - p)\r
    s = small_point(rng)\r
    while normal.dot(s - p) == 0:\r
        s = small_point(rng)  # A point on the plane is at distance 0.\r
    (a, b, c, d), equation_steps = point_normal_steps(normal, p)\r
    distance, step = distance_to_plane_step(s, sympy.Matrix([a, b, c]), d)\r
    return Problem(\r
        rf"Find the distance from \${named_point('S', s)}$ to the plane through \${named_point('P', p)}$, "\r
        rf"\${named_point('Q', q)}$, and \${named_point('R', r)}$.",\r
        distance,\r
        (),\r
        [vectors_step(p, q, r), normal_part, *equation_steps, step],\r
    )\r
\r
\r
def parallel_planes_problem(rng):\r
    normal, multiple = small_normal(rng), rng.choice([2, 3, -2])\r
    first_d, second_d = rng.randint(-6, 6), rng.randint(-12, 12)\r
    while second_d == multiple * first_d:\r
        second_d = rng.randint(-12, 12)  # The same plane twice.\r
    second_normal = multiple * normal\r
    # A point on the first plane: the other two coordinates set to 0.\r
    index = next(i for i, k in enumerate(normal) if k != 0)\r
    point = sympy.zeros(3, 1)\r
    point[index] = sympy.Rational(first_d, normal[index])\r
    distance, step = distance_to_plane_step(point, second_normal, second_d)\r
    return Problem(\r
        rf"Find the distance between the parallel planes \${plane_equation_latex(*normal, first_d)}$ and "\r
        rf"\${plane_equation_latex(*second_normal, second_d)}$.",\r
        distance,\r
        (),\r
        [\r
            make_step(\r
                "Check that the planes are parallel",\r
                r"Their normal vectors are multiples of each other, so the planes are parallel and stay "\r
                r"the same distance apart everywhere.",\r
                [rf"{vector_latex(second_normal)} = {multiple}\\,{vector_latex(normal)}"],\r
            ),\r
            make_step(\r
                "A point on the first plane",\r
                r"Any point on the first plane will do. Set two coordinates to $0$ and solve for the third.",\r
                [point_latex(point)],\r
            ),\r
            step,\r
        ],\r
    )\r
\r
\r
# About one problem in this many is a special case: lines that meet or run\r
# parallel, a point on the line, or a line parallel to the xy-plane. Exams ask\r
# about them too, just less often.\r
SPECIAL_CASE_CHANCE = 0.1\r
ZERO = sympy.zeros(3, 1)\r
\r
\r
def line_latex(point, direction, name="", parameter="t"):\r
    return rf"\\mathbf{{r}}{name}({parameter}) = {vector_latex(point)} + {parameter}\\,{vector_latex(direction)}"\r
\r
\r
def nonzero_multiplier(rng):\r
    return rng.choice([-2, -1, 1, 2])\r
\r
\r
# Half of the line and plane problems are multiple choice, with this many choices.\r
MULTIPLE_CHOICE_CHANCE = 0.5\r
CHOICE_COUNT = 4\r
\r
\r
def middle_sign_slip(vector):\r
    """The vector with its middle component's sign flipped: the usual slip in a\r
    cross product, whose middle term has the opposite sign."""\r
    return sympy.Matrix([vector[0], -vector[1], vector[2]])\r
\r
\r
def nudges(kind, expected):\r
    """Small changes to the right answer, for when the mistakes repeat each\r
    other or land on the right answer."""\r
    first, second = expected\r
    units = [sympy.Matrix([1 if k == i else 0 for k in range(3)]) for i in range(3)]\r
    if kind == "line":\r
        return [(first + unit, second) for unit in units] + [(first, second + unit) for unit in units]\r
    return [(first, second + shift) for shift in (1, -1, 2)] + [(first + unit, second) for unit in units]\r
\r
\r
def offer_choices(rng, problem, mistakes):\r
    """Half the time, a line or plane problem becomes multiple choice: the\r
    right answer and wrong ones from common mistakes, in random order."""\r
    if rng.random() >= MULTIPLE_CHOICE_CHANCE:\r
        return problem\r
    is_line = problem.kind == "line"\r
    same = same_line if is_line else same_plane\r
    options = [problem.expected]\r
    for candidate in [*mistakes, *nudges(problem.kind, problem.expected)]:\r
        # A line needs a direction, and a plane a normal.\r
        if candidate[1 if is_line else 0] == ZERO:\r
            continue\r
        if not any(same(candidate, option) for option in options):\r
            options.append(candidate)\r
        if len(options) == CHOICE_COUNT:\r
            break\r
    order = list(range(CHOICE_COUNT))\r
    rng.shuffle(order)\r
    show = line_latex if is_line else plane_latex\r
    problem.choices = [show(*options[index]) for index in order]\r
    problem.correct_choice = order.index(0)\r
    return problem\r
\r
\r
def point_line_distance_steps(point, start, direction, name="S"):\r
    """The distance from a point to the line start + t direction, and its steps."""\r
    gap = point - start\r
    cross, cross_step = cross_product_step(gap, direction)\r
    squares_top = " + ".join(f"{factor_latex(k)}^{{2}}" for k in cross)\r
    squares_bottom = " + ".join(f"{factor_latex(k)}^{{2}}" for k in direction)\r
    distance = sympy.radsimp(length(cross) / length(direction))\r
    arrow = rf"\\overrightarrow{{P{name}}}"\r
    steps = [\r
        make_step(\r
            "An arrow from the line to the point",\r
            rf"Let $P$ be the line's point at $t = 0$. The arrow from $P$ to \${name}$ is \${arrow} = {name} - P$.",\r
            [rf"{arrow} = {vector_latex(gap)}"],\r
        ),\r
        cross_step,\r
        make_step(\r
            "Distance from a point to a line",\r
            rf"$|{arrow} \\times \\mathbf{{v}}|$ is the area of the parallelogram on \${arrow}$ and the line's "\r
            r"direction $\\mathbf{v}$. Dividing by its base $|\\mathbf{v}|$ gives its height, which is the "\r
            rf"distance: $D = \\frac{{|{arrow} \\times \\mathbf{{v}}|}}{{|\\mathbf{{v}}|}}$.",\r
            ["D", rf"\\frac{{\\sqrt{{{squares_top}}}}}{{\\sqrt{{{squares_bottom}}}}}", to_latex(distance)],\r
        ),\r
    ]\r
    if distance == 0:\r
        steps.append(\r
            make_step(\r
                "The point is on the line",\r
                rf"The cross product is $\\mathbf{{0}}$, so \${arrow}$ runs along the line: \${name}$ is on the "\r
                "line itself, and its distance from the line is $0$.",\r
                ["D = 0"],\r
            )\r
        )\r
    return distance, steps\r
\r
\r
def lines_distance_problem(rng):\r
    """The distance between two lines: usually skew, rarely meeting or parallel.\r
    The prompt doesn't say which, so telling them apart is part of the problem."""\r
    case = rng.choice(["meet", "parallel"]) if rng.random() < SPECIAL_CASE_CHANCE else "skew"\r
    while True:\r
        p, v = small_point(rng), small_normal(rng)\r
        if case == "parallel":\r
            multiplier = nonzero_multiplier(rng)\r
            w, q = multiplier * v, small_point(rng)\r
            if v.cross(q - p) != ZERO:  # Q on the first line would make them one line.\r
                break\r
        elif case == "meet":\r
            w = small_normal(rng)\r
            if v.cross(w) != ZERO:\r
                meeting = p + nonzero_multiplier(rng) * v\r
                q = meeting - nonzero_multiplier(rng) * w\r
                break\r
        else:\r
            q, w = small_point(rng), small_normal(rng)\r
            if v.cross(w) != ZERO and v.cross(w).dot(q - p) != 0:\r
                break\r
    prompt = (\r
        rf"Find the distance between the lines \${line_latex(p, v, '_1')}$ and \${line_latex(q, w, '_2', 's')}$."\r
    )\r
    if case == "parallel":\r
        distance, steps = point_line_distance_steps(q, p, v, "Q")\r
        parallel_step = make_step(\r
            "The lines are parallel",\r
            r"$\\mathbf{v}_2$ is a multiple of $\\mathbf{v}_1$, so the lines run parallel and stay the same distance "\r
            r"apart everywhere. That distance is the distance from $Q$, the second line's point at $s = 0$, to "\r
            "the first line.",\r
            [rf"{vector_latex(w)} = {factor_latex(multiplier)}\\,{vector_latex(v)}"],\r
        )\r
        return Problem(prompt, distance, (), [parallel_step, *steps])\r
    gap = q - p\r
    common, common_step = cross_product_step(v, w)\r
    top = sympy.Abs(common.dot(gap))\r
    distance = sympy.radsimp(top / length(common))\r
    products = " + ".join(rf"{factor_latex(a)} \\cdot {factor_latex(b)}" for a, b in zip(gap, common))\r
    squares = " + ".join(f"{factor_latex(k)}^{{2}}" for k in common)\r
    steps = [\r
        make_step(\r
            "A direction perpendicular to both lines",\r
            r"The directions aren't multiples of each other, so the lines aren't parallel. The shortest "\r
            r"segment between them is perpendicular to both, so it runs along "\r
            r"$\\mathbf{n} = \\mathbf{v}_1 \\times \\mathbf{v}_2$.",\r
            [rf"\\mathbf{{v}}_1 = {vector_latex(v)}, \\quad \\mathbf{{v}}_2 = {vector_latex(w)}"],\r
        ),\r
        common_step,\r
        make_step(\r
            "An arrow from one line to the other",\r
            r"Take any point on each line, $P$ on the first and $Q$ on the second ($t = 0$ and $s = 0$), "\r
            r"and subtract: $\\overrightarrow{PQ} = Q - P$.",\r
            [rf"\\overrightarrow{{PQ}} = {vector_latex(gap)}"],\r
        ),\r
        make_step(\r
            "Distance between the lines",\r
            r"The distance is how much of $\\overrightarrow{PQ}$ points along $\\mathbf{n}$: "\r
            r"$D = \\frac{|\\overrightarrow{PQ} \\cdot \\mathbf{n}|}{|\\mathbf{n}|}$.",\r
            [\r
                "D",\r
                rf"\\frac{{\\left|{products}\\right|}}{{\\sqrt{{{squares}}}}}",\r
                rf"\\frac{{{to_latex(top)}}}{{{to_latex(length(common))}}}",\r
                to_latex(distance),\r
            ],\r
        ),\r
    ]\r
    if distance == 0:\r
        steps.append(\r
            make_step(\r
                "The lines meet",\r
                r"A distance of $0$ means the lines cross each other, so they aren't skew.",\r
                ["D = 0"],\r
            )\r
        )\r
    return Problem(prompt, distance, (), steps)\r
\r
\r
def point_to_line_problem(rng):\r
    """The distance from a point to a line; rarely, the point is on the line."""\r
    on_line = rng.random() < SPECIAL_CASE_CHANCE\r
    while True:\r
        p, v = small_point(rng), small_normal(rng)\r
        s = p + nonzero_multiplier(rng) * v if on_line else small_point(rng)\r
        if on_line or (s - p).cross(v) != ZERO:\r
            break\r
    distance, steps = point_line_distance_steps(s, p, v)\r
    return Problem(\r
        rf"Find the distance from \${named_point('S', s)}$ to the line \${line_latex(p, v)}$.",\r
        distance,\r
        (),\r
        steps,\r
    )\r
\r
\r
def plane_containing_line_problem(rng):\r
    """The plane through a line and a point off it, as a whole equation."""\r
    while True:\r
        p, q = small_point(rng), small_point(rng)\r
        v = small_normal(rng)\r
        # A point on the line lies on many planes through it, not one.\r
        if v.cross(q - p) != ZERO:\r
            break\r
    gap = q - p\r
    normal, cross_step = cross_product_step(v, gap)\r
    (a, b, c, d), equation_steps = point_normal_steps(normal, p)\r
    slipped = middle_sign_slip(sympy.Matrix([a, b, c]))\r
    mistakes = [\r
        (slipped, slipped.dot(p)),  # The cross product's middle component with the wrong sign.\r
        (v, v.dot(p)),  # The line's direction used as the normal.\r
        (sympy.Matrix([a, b, c]), -d),  # The constant moved across without changing its sign.\r
    ]\r
    problem = Problem(\r
        rf"Find the plane that contains the line \${line_latex(p, v)}$ and the point \${named_point('Q', q)}$.",\r
        (sympy.Matrix([a, b, c]), d),\r
        (X, Y, Z),\r
        [\r
            make_step(\r
                "Two vectors in the plane",\r
                r"The line's direction $\\mathbf{v}$ lies in the plane. So does the arrow from $P$ (the line's "\r
                r"point at $t = 0$) to $Q$: $\\overrightarrow{PQ} = Q - P$.",\r
                [rf"\\mathbf{{v}} = {vector_latex(v)}, \\quad \\overrightarrow{{PQ}} = {vector_latex(gap)}"],\r
            ),\r
            make_step(\r
                "Normal vector from the line and the point",\r
                r"The cross product of those two vectors is perpendicular to both, so it is a normal vector "\r
                r"$\\mathbf{n} = \\mathbf{v} \\times \\overrightarrow{PQ}$ of the plane.",\r
                [vector_latex(normal)],\r
                [cross_step],\r
            ),\r
            *equation_steps,\r
        ],\r
        kind="plane",\r
    )\r
    return offer_choices(rng, problem, mistakes)\r
\r
\r
def line_of_intersection(first, d1, second, d2):\r
    """Where the planes first · r = d1 and second · r = d2 meet: a point on the\r
    line, its direction, and which coordinate was set to 0 to find the point."""\r
    direction = first.cross(second)\r
    # z = 0 when the line crosses the xy-plane, as textbooks usually do.\r
    index = next(i for i in (2, 0, 1) if direction[i] != 0)\r
    i, j = (k for k in range(3) if k != index)\r
    # Solving the two equations for the other coordinates: the determinant is\r
    # ± direction[index], which isn't 0.\r
    determinant = first[i] * second[j] - second[i] * first[j]\r
    point = sympy.zeros(3, 1)\r
    point[i] = sympy.Rational(d1 * second[j] - d2 * first[j], determinant)\r
    point[j] = sympy.Rational(first[i] * d2 - second[i] * d1, determinant)\r
    return point, direction, index\r
\r
\r
def planes_line_problem(rng):\r
    """The whole line where two planes meet; rarely, it runs parallel to the\r
    xy-plane, so the usual z = 0 doesn't give a point."""\r
    flat = rng.random() < SPECIAL_CASE_CHANCE\r
    while True:\r
        first, second = small_normal(rng), small_normal(rng)\r
        direction = first.cross(second)\r
        if direction != ZERO and (direction[2] == 0) == flat:\r
            break\r
    d1, d2 = rng.randint(-6, 6), rng.randint(-6, 6)\r
    point, direction, index = line_of_intersection(first, d1, second, d2)\r
    _, cross_step = cross_product_step(first, second)\r
    name = "xyz"[index]\r
    i, j = (k for k in range(3) if k != index)\r
\r
    def with_zero(normal, d):\r
        return rf"{signed_sum([(normal[i], 'xyz'[i]), (normal[j], 'xyz'[j])])} = {to_latex(d)}"\r
\r
    mistakes = [\r
        (point, first),  # The first plane's normal used as the direction.\r
        (point, middle_sign_slip(direction)),  # The cross product's middle component with the wrong sign.\r
        (point + first, direction),  # A point on the second plane but not the first.\r
    ]\r
    problem = Problem(\r
        rf"The planes \${plane_equation_latex(*first, d1)}$ and \${plane_equation_latex(*second, d2)}$ meet in a "\r
        "line. Find that line.",\r
        (point, direction),\r
        (T,),\r
        [\r
            make_step(\r
                "Direction of the line",\r
                r"The line lies in both planes, so it is perpendicular to both normal vectors, and their cross "\r
                r"product $\\mathbf{n}_1 \\times \\mathbf{n}_2$ points along it.",\r
                [rf"\\mathbf{{n}}_1 = {vector_latex(first)}, \\quad \\mathbf{{n}}_2 = {vector_latex(second)}"],\r
            ),\r
            cross_step,\r
            make_step(\r
                "A point on the line",\r
                rf"Any point on both planes will do. The direction's \${name}$-component isn't $0$, so the line "\r
                rf"crosses \${name} = 0$: set \${name} = 0$ in both equations and solve for the other two.",\r
                [separate(with_zero(first, d1), with_zero(second, d2), rf"(x, y, z) = {point_latex(point)}")],\r
            ),\r
            make_step(\r
                "The line",\r
                r"A line is a point plus multiples of its direction: $\\mathbf{r}(t) = \\mathbf{r}_0 + t\\mathbf{v}$.",\r
                [line_latex(point, direction)],\r
            ),\r
        ],\r
        kind="line",\r
    )\r
    return offer_choices(rng, problem, mistakes)\r
\r
\r
def perpendicular_line_problem(rng):\r
    """The line through a point, perpendicular to the plane through three others."""\r
    p, q = small_point(rng), small_point(rng)\r
    while q == p:\r
        q = small_point(rng)\r
    r = small_point(rng)\r
    while (q - p).cross(r - p) == ZERO:\r
        r = small_point(rng)  # Three points on one line give no single plane.\r
    s = small_point(rng)\r
    normal, normal_part = normal_step(q - p, r - p)\r
    mistakes = [\r
        (s, q - p),  # An arrow in the plane used as the direction.\r
        (p, normal),  # The line started at P instead of S.\r
        (s, middle_sign_slip(normal)),  # The cross product's middle component with the wrong sign.\r
    ]\r
    problem = Problem(\r
        rf"Find the line through \${named_point('S', s)}$ that is perpendicular to the plane through "\r
        rf"\${named_point('P', p)}$, \${named_point('Q', q)}$, and \${named_point('R', r)}$.",\r
        (s, normal),\r
        (T,),\r
        [\r
            vectors_step(p, q, r),\r
            normal_part,\r
            make_step(\r
                "The perpendicular line",\r
                r"A line perpendicular to the plane runs along its normal vector. Start it at $S$: "\r
                r"$\\mathbf{r}(t) = S + t\\mathbf{n}$.",\r
                [line_latex(s, normal)],\r
            ),\r
        ],\r
        kind="line",\r
    )\r
    return offer_choices(rng, problem, mistakes)\r
\r
\r
def planes_intersection_problem(rng):\r
    """Where the line in which two planes meet crosses the xy-plane."""\r
    while True:\r
        first, second = small_normal(rng), small_normal(rng)\r
        # A zero here makes the planes parallel, or the line parallel to the xy-plane.\r
        if first[0] * second[1] - first[1] * second[0] != 0:\r
            break\r
    d1, d2 = rng.randint(-6, 6), rng.randint(-6, 6)\r
    determinant = first[0] * second[1] - second[0] * first[1]\r
    x_value = sympy.Rational(d1 * second[1] - d2 * first[1], determinant)\r
    y_value = sympy.Rational(first[0] * d2 - second[0] * d1, determinant)\r
    return Problem(\r
        rf"The planes \${plane_equation_latex(*first, d1)}$ and \${plane_equation_latex(*second, d2)}$ meet in a "\r
        r"line. Where does that line cross the $xy$-plane? Find the $x$-coordinate of that point.",\r
        x_value,\r
        (),\r
        [\r
            make_step(\r
                "Both equations hold on the line",\r
                r"Every point of the line is on both planes. The line crosses the $xy$-plane where $z = 0$, so "\r
                r"set $z = 0$ in both equations.",\r
                [\r
                    separate(\r
                        rf"{signed_sum([(first[0], 'x'), (first[1], 'y')])} = {to_latex(d1)}",\r
                        rf"{signed_sum([(second[0], 'x'), (second[1], 'y')])} = {to_latex(d2)}",\r
                    )\r
                ],\r
            ),\r
            make_step(\r
                "Solve for x and y",\r
                r"Eliminate $y$: multiply the first equation by the second's $y$-coefficient and the second by "\r
                r"the first's, then subtract. For $a_1 x + b_1 y = d_1$ and $a_2 x + b_2 y = d_2$ this gives "\r
                r"$x = \\frac{d_1 b_2 - d_2 b_1}{a_1 b_2 - a_2 b_1}$, and then $y$ follows.",\r
                [\r
                    "x",\r
                    rf"\\frac{{{factor_latex(d1)} \\cdot {factor_latex(second[1])} - {factor_latex(d2)} \\cdot "\r
                    rf"{factor_latex(first[1])}}}{{{factor_latex(first[0])} \\cdot {factor_latex(second[1])} - "\r
                    rf"{factor_latex(second[0])} \\cdot {factor_latex(first[1])}}}",\r
                    to_latex(x_value),\r
                ],\r
            ),\r
            make_step(\r
                "The point where the line crosses",\r
                r"Putting $x$ back into either equation gives $y$, and $z$ is $0$ there.",\r
                [rf"(x, y, z) = {point_latex(sympy.Matrix([x_value, y_value, 0]))}"],\r
            ),\r
        ],\r
    )\r
\r
\r
# Level 1 is the basics, level 2 is a formula or two at a time like Stewart's\r
# exercises, and level 3 combines ideas the way exam problems do, with some\r
# answers that are a whole line or plane.\r
LINES_AND_PLANES_LEVELS = {\r
    1: [lines_and_planes_basics],\r
    2: [\r
        point_plane_distance_problem,\r
        line_meets_plane_problem,\r
        distance_to_plane_through_points_problem,\r
        parallel_planes_problem,\r
        planes_intersection_problem,\r
    ],\r
    3: [\r
        lines_distance_problem,\r
        point_to_line_problem,\r
        plane_containing_line_problem,\r
        planes_line_problem,\r
        perpendicular_line_problem,\r
    ],\r
}\r
\r
\r
def lines_and_planes_problem(rng, level):\r
    return rng.choice(LINES_AND_PLANES_LEVELS[level])(rng)\r
\r
\r
GENERATORS = {\r
    "vectors": vector_problem,\r
    "partial-derivatives": partial_derivative_problem,\r
    "double-integrals": double_integral_problem,\r
    "polar-double-integrals": polar_double_problem,\r
    "change-of-variables": change_of_variables_problem,\r
    "triple-integrals": triple_integral_problem,\r
    "parametric-polar": curve_problem,\r
    "space-curves": space_curve_problem,\r
    "cylindrical-spherical": coordinates_problem,\r
    "directional-derivatives": directional_problem,\r
    "tangent-planes": tangent_problem,\r
    "optimization": optimization_problem,\r
    "line-integrals": line_integral_problem,\r
    "greens-theorem": green_problem,\r
    "curl-divergence": curl_divergence_problem,\r
    "surface-integrals": surface_problem,\r
    "divergence-theorem": divergence_problem,\r
    "stokes-theorem": stokes_problem,\r
    "cross-product": cross_product_problem,\r
}\r
\r
# Lessons whose practice gets harder as the student keeps going, up to the top\r
# level and never past it. These generators also take the level.\r
LEVELED_GENERATORS = {\r
    "lines-and-planes": lines_and_planes_problem,\r
}\r
TOP_LEVEL = 3\r
\r
\r
def levels_of(lesson):\r
    return TOP_LEVEL if lesson in LEVELED_GENERATORS else 1\r
\r
\r
def practice_level(request):\r
    level = request.get("practiceLevel", 1)\r
    if not isinstance(level, int) or level < 1:\r
        raise InputError("That practice level doesn't exist.")\r
    return min(level, levels_of(request.get("lesson")))\r
\r
\r
def build_problem(request):\r
    lesson, seed = request.get("lesson"), request.get("seed")\r
    if not isinstance(seed, int) or (lesson not in GENERATORS and lesson not in LEVELED_GENERATORS):\r
        raise InputError("That practice problem doesn't exist.")\r
    level = practice_level(request) if lesson in LEVELED_GENERATORS else 1\r
    return cached_problem(lesson, seed, level)\r
\r
\r
# The page asks for each problem up to three times: to show it, for its hints,\r
# and to check an answer. Building one can take a second or more, so the most\r
# recent are kept. Problems aren't changed after they are built.\r
@functools.lru_cache(maxsize=16)\r
def cached_problem(lesson, seed, level):\r
    rng = random.Random(seed)\r
    if lesson in LEVELED_GENERATORS:\r
        return LEVELED_GENERATORS[lesson](rng, level)\r
    return GENERATORS[lesson](rng)\r
\r
\r
def practice(request):\r
    problem = build_problem(request)\r
    return {\r
        "ok": True,\r
        "operation": "practice",\r
        "prompt": problem.prompt,\r
        "variables": [variable.name for variable in problem.variables],\r
        "level": practice_level(request),\r
        "levels": levels_of(request.get("lesson")),\r
        "answerLabel": ANSWER_LABELS.get(problem.kind),\r
        "choices": problem.choices,\r
    }\r
\r
\r
def expected_latex(problem):\r
    if problem.kind == "line":\r
        return line_latex(*problem.expected)\r
    if problem.kind == "plane":\r
        return plane_latex(*problem.expected)\r
    if problem.kind in ("vector", "direction"):\r
        return vector_latex(problem.expected)\r
    return to_latex(problem.expected)\r
\r
\r
def read_answer(problem, latex):\r
    """The student's answer, whether it is right, and how to show it."""\r
    if problem.kind == "line":\r
        line = parse_line_answer(latex)\r
        return same_line(line, problem.expected), line_latex(*line)\r
    if problem.kind == "plane":\r
        plane = parse_plane_answer(latex)\r
        return same_plane(plane, problem.expected), plane_latex(*plane)\r
    if problem.kind == "vector":\r
        vector = parse_vector_answer(latex)\r
        # Each component counts the way a one-number answer does: exact, or a\r
        # decimal with four significant digits.\r
        correct = all(is_correct(typed, expected, ()) for typed, expected in zip(vector, problem.expected))\r
        return correct, vector_latex(vector)\r
    if problem.kind == "direction":\r
        # Any nonzero vector pointing the same way, or the opposite way, counts.\r
        vector = parse_vector_answer(latex)\r
        correct = vector != sympy.zeros(3, 1) and parallel(vector, problem.expected)\r
        return correct, vector_latex(vector)\r
    answer = parse_function(latex_to_text(latex), problem.variables)\r
    return is_correct(answer, problem.expected, problem.variables), to_latex(answer)\r
\r
\r
def is_correct(answer, expected, variables):\r
    if sympy.simplify(answer - expected) == 0:\r
        return True\r
    if variables:\r
        return agree_numerically(answer, expected, variables)\r
    try:\r
        answer_value, expected_value = complex(answer.evalf(30)), complex(expected.evalf(30))\r
    except TypeError:  # Something symbolic remained, so it can't be compared as a number.\r
        return False\r
    return abs(answer_value - expected_value) <= DECIMAL_TOLERANCE * max(1, abs(expected_value))\r
\r
\r
def check(request):\r
    problem = build_problem(request)\r
    choice = request.get("choice")\r
    if choice is not None:\r
        if problem.choices is None or not isinstance(choice, int) or not 0 <= choice < len(problem.choices):\r
            raise InputError("That choice doesn't exist.")\r
        correct, your_answer = choice == problem.correct_choice, problem.choices[choice]\r
    else:\r
        correct, your_answer = read_answer(problem, request.get("answer", ""))\r
    return {\r
        "ok": True,\r
        "operation": "check",\r
        "correct": correct,\r
        "answerLatex": expected_latex(problem),\r
        "yourAnswerLatex": your_answer,\r
        "steps": problem.steps,\r
    }\r
\r
\r
def solution(request):\r
    """The answer and its steps. The page turns the steps into hints and never\r
    shows the answer early."""\r
    problem = build_problem(request)\r
    return {\r
        "ok": True,\r
        "operation": "solution",\r
        "answerLatex": expected_latex(problem),\r
        "steps": problem.steps,\r
    }\r
`,"./python/mathlab/progress.py":`"""Progress messages for long calculations, shown on the page while it waits.\r
\r
run_request() sets a listener for the duration of a request; any module can\r
call report() to say what it is trying, such as "Trying the textbook rules…".\r
"""\r
\r
_listener = None\r
\r
\r
def listen(listener):\r
    """Send reports to listener (a function taking a message), or stop with None."""\r
    global _listener\r
    _listener = listener\r
\r
\r
def report(message):\r
    if _listener is not None:\r
        _listener(message)\r
`,"./python/mathlab/region.py":`"""Help for iterated integrals over a region: sample points inside it, and\r
simplifying a partial result where it is used, inside the region.\r
\r
An inner integral's result often comes back in a form SymPy can't simplify on\r
its own, because SymPy doesn't know the region. Over the unit disk, the middle\r
integral of the ball's volume comes back as\r
2(1 − x²) arcsin(√(1/(1 − x²)) √(1 − x²)), inside "if −1 < x < 1": the arcsine\r
is π/2 everywhere in the region, but SymPy can't assume 1 − x² > 0, and\r
integrating the unsimplified form gave a wrong answer. Every rewrite here is\r
kept only if it agrees numerically with the original at points inside the\r
region, and the final answer is checked independently as well.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
# Where sample points sit inside each variable's interval, as fractions of its\r
# width. Rewrites are found with the first set and must also hold on the\r
# second, irregular one, so a wave like sin(6πx), which is 0 at every sixth,\r
# can't pass for a constant.\r
SAMPLE_FRACTIONS = [sympy.Rational(index, 6) for index in range(1, 6)]\r
CHECK_FRACTIONS = [sympy.Rational(n, d) for n, d in ((13, 97), (31, 89), (47, 83), (59, 79), (71, 73))]\r
AGREEMENT_TOLERANCE = 1e-12\r
# A rounding-size imaginary part, as from √(1 − x²) evaluated just outside the\r
# region's edge, is dropped when it is at most this fraction of the real part.\r
IMAGINARY_TOLERANCE = mpmath.mpf("1e-9")\r
\r
\r
def real_number(value):\r
    """value as a real mpf, dropping a rounding-size imaginary part."""\r
    if isinstance(value, mpmath.mpc) and abs(value.imag) <= IMAGINARY_TOLERANCE * max(1, abs(value.real)):\r
        return value.real\r
    return value\r
\r
\r
def sample_points(variables, bounds, fractions):\r
    """Exact points inside the region, as substitution dictionaries.\r
\r
    variables run from the innermost of those sampled outward, and bounds[i]\r
    is the (lower, upper) pair of variables[i], which may use the variables\r
    after it. The last pair is numbers.\r
    """\r
    points = [{}]\r
    for variable, (low, high) in reversed(list(zip(variables, bounds))):\r
        next_points = []\r
        for point in points:\r
            ends = [sympy.sympify(bound).subs(point) for bound in (low, high)]\r
            if not all(end.is_real for end in ends) or ends[0] == ends[1]:\r
                continue  # Outside the region, or where it has no width.\r
            next_points.extend(\r
                {**point, variable: ends[0] + (ends[1] - ends[0]) * fraction} for fraction in fractions\r
            )\r
        points = next_points\r
    return points\r
\r
\r
def numeric_value(expression, point):\r
    try:\r
        return complex(expression.subs(point).evalf(30))\r
    except (TypeError, ValueError):  # Something symbolic remained.\r
        return None\r
\r
\r
def agree(first, second, points):\r
    for point in points:\r
        a, b = numeric_value(first, point), numeric_value(second, point)\r
        if a is None or b is None or abs(a - b) > AGREEMENT_TOLERANCE * max(1, abs(a)):\r
            return False\r
    return True\r
\r
\r
def choose_piece(expression, points):\r
    """The piece of a Piecewise that holds at every point, or the expression itself."""\r
    chosen = set()\r
    for point in points:\r
        for index, (_, condition) in enumerate(expression.args):\r
            holds = condition.subs(point)\r
            if holds is sympy.true:\r
                chosen.add(index)\r
                break\r
            if holds is not sympy.false:\r
                return expression  # Can't tell, so keep every piece.\r
    if len(chosen) != 1:\r
        return expression\r
    return expression.args[chosen.pop()][0]\r
\r
\r
def is_constant(expression, points):\r
    values = [numeric_value(expression, point) for point in points]\r
    if any(value is None for value in values):\r
        return False\r
    return all(abs(value - values[0]) <= AGREEMENT_TOLERANCE * max(1, abs(values[0])) for value in values)\r
\r
\r
def rewrite(expression, variables, points):\r
    """Replace pieces that are constant inside the region with their exact values,\r
    and Piecewise expressions with the piece that holds there."""\r
    if (\r
        not isinstance(expression, sympy.Expr)\r
        or expression.is_Atom\r
        or not expression.free_symbols & set(variables)\r
    ):\r
        return expression\r
    if isinstance(expression, sympy.Piecewise):\r
        piece = choose_piece(expression, points)\r
        # A Piecewise whose piece can't be chosen is kept whole.\r
        return expression if piece is expression else rewrite(piece, variables, points)\r
    if not expression.is_polynomial(*variables) and is_constant(expression, points):\r
        return sympy.simplify(expression.subs(points[0]))\r
    return expression.func(*(rewrite(argument, variables, points) for argument in expression.args))\r
\r
\r
def simplify_on_region(expression, variables, bounds):\r
    """expression, a function of variables, simplified for points inside the\r
    region; unchanged if no simpler form agrees with it there."""\r
    if not expression.free_symbols & set(variables):\r
        return expression\r
    points = sample_points(variables, bounds, SAMPLE_FRACTIONS)\r
    check_points = sample_points(variables, bounds, CHECK_FRACTIONS)\r
    if not points or not check_points:\r
        return expression\r
    try:\r
        simpler = sympy.simplify(rewrite(expression, variables, points))\r
    except Exception:  # Simplifying is optional; any failure keeps the original.\r
        return expression\r
    if simpler == expression or not agree(simpler, expression, points + check_points):\r
        return expression\r
    return simpler\r
`,"./python/mathlab/reverse_order.py":`"""Reversing the order of a double integral: the same region described the\r
other way, for when integrating in the given order needs a function with no\r
elementary antiderivative (like ∫ sin(y²) dy) but the other order doesn't.\r
\r
The textbook cases are handled: each inside bound is constant or always\r
increasing or always decreasing, so it can be solved for the outside\r
variable. The new bounds are then confirmed numerically to describe the same\r
region before they are used.\r
"""\r
\r
import math\r
\r
import sympy\r
\r
from mathlab.expressions import to_latex\r
from mathlab.numerical import iterated_float_value\r
from mathlab.steps import make_step\r
\r
# Points inside an interval where slopes and bounds are compared.\r
SAMPLE_COUNT = 7\r
# Both descriptions must give integrals this close to count as the same region.\r
SAME_REGION = 1e-9\r
\r
\r
def is_elementary(expression):\r
    """Whether expression is made of elementary functions only: no special\r
    functions (like the Fresnel integral) and no unevaluated integrals."""\r
    if expression.has(sympy.Integral):\r
        return False\r
    return not any(\r
        type(function).__module__.startswith("sympy.functions.special")\r
        for function in expression.atoms(sympy.Function)\r
    )\r
\r
\r
def samples(low, high):\r
    return [low + (high - low) * sympy.Rational(k, SAMPLE_COUNT + 1) for k in range(1, SAMPLE_COUNT + 1)]\r
\r
\r
def number(expression):\r
    """expression as a float, or None if it isn't a real number."""\r
    try:\r
        value = complex(sympy.N(expression))\r
    except (TypeError, ValueError):\r
        return None\r
    return value.real if abs(value.imag) < 1e-12 and math.isfinite(value.real) else None\r
\r
\r
def direction(bound, variable, low, high):\r
    """1 if bound always increases on (low, high), -1 if it always decreases,\r
    0 if it is constant, None otherwise."""\r
    if not bound.has(variable):\r
        return 0\r
    slope = sympy.diff(bound, variable)\r
    signs = set()\r
    for point in samples(low, high):\r
        value = number(slope.subs(variable, point))\r
        if value is None:\r
            return None\r
        if abs(value) > 1e-12:\r
            signs.add(1 if value > 0 else -1)\r
    return signs.pop() if len(signs) == 1 else None\r
\r
\r
def inverse(bound, inside, outside, low, high):\r
    """outside in terms of inside along the curve inside = bound(outside), or\r
    None: the one solution that leads back to the same point."""\r
    target = sympy.Dummy("target", real=True)\r
    try:\r
        solutions = sympy.solve(sympy.Eq(target, bound), outside)\r
    except (NotImplementedError, ValueError):\r
        return None\r
    middle = (low + high) / 2\r
    at_middle = bound.subs(outside, middle)\r
    found = [\r
        solution\r
        for solution in solutions\r
        if (value := number(solution.subs(target, at_middle))) is not None\r
        and abs(value - number(middle)) < 1e-9\r
    ]\r
    return found[0].subs(target, inside) if len(found) == 1 else None\r
\r
\r
def dominant(candidates, variable, low, high, pick):\r
    """The candidate that is always the largest (pick=max) or smallest\r
    (pick=min) on (low, high), or None if that changes partway."""\r
    winners = set()\r
    for point in samples(low, high):\r
        values = [number(candidate.subs(variable, point)) for candidate in candidates]\r
        if None in values:\r
            return None\r
        best = pick(values)\r
        winners.add(next(index for index, value in enumerate(values) if abs(value - best) < 1e-12))\r
    return candidates[winners.pop()] if len(winners) == 1 else None\r
\r
\r
def reversed_bounds(inside, outside, inner_bounds, outer_bounds):\r
    """The region a ≤ outside ≤ b, g₁(outside) ≤ inside ≤ g₂(outside),\r
    described the other way: ((h₁, h₂), (c, d)) with c ≤ inside ≤ d and\r
    h₁(inside) ≤ outside ≤ h₂(inside). None when it can't be done that simply."""\r
    a, b = outer_bounds\r
    lower, upper = (sympy.sympify(bound) for bound in inner_bounds)\r
    ends = [number(bound.subs(outside, end)) for bound in (lower, upper) for end in (a, b)]\r
    if None in ends:\r
        return None\r
    c = min((lower.subs(outside, end) for end in (a, b)), key=number)\r
    d = max((upper.subs(outside, end) for end in (a, b)), key=number)\r
    if number(c) >= number(d):\r
        return None\r
    lows, highs = [sympy.sympify(a)], [sympy.sympify(b)]\r
    for bound, is_lower in ((lower, True), (upper, False)):\r
        way = direction(bound, outside, a, b)\r
        if way is None:\r
            return None\r
        if way == 0:\r
            continue\r
        solved = inverse(bound, inside, outside, a, b)\r
        if solved is None:\r
            return None\r
        # inside ≥ an increasing lower bound means outside ≤ its inverse, and so on.\r
        (highs if is_lower == (way == 1) else lows).append(solved)\r
    new_lower = dominant(lows, inside, c, d, max)\r
    new_upper = dominant(highs, inside, c, d, min)\r
    if new_lower is None or new_upper is None:\r
        return None\r
    candidate = ((sympy.simplify(new_lower), sympy.simplify(new_upper)), (c, d))\r
    return candidate if same_region(inside, outside, inner_bounds, outer_bounds, candidate) else None\r
\r
\r
def same_region(inside, outside, inner_bounds, outer_bounds, candidate):\r
    """Whether both descriptions give the same ∬ 1 dA and ∬ (1 + x + 2y + xy) dA."""\r
    (new_inner, new_outer) = candidate\r
    for test in (sympy.Integer(1), 1 + inside + 2 * outside + inside * outside):\r
        given = iterated_float_value(test, (inside, outside), (inner_bounds, outer_bounds), 4)\r
        other = iterated_float_value(test, (outside, inside), (new_inner, new_outer), 4)\r
        if not (math.isfinite(given) and math.isfinite(other)):\r
            return False\r
        if abs(given - other) > SAME_REGION * max(1, abs(given)):\r
            return False\r
    return True\r
\r
\r
def reverse_step(function, inside, outside, inner_bounds, outer_bounds, candidate):\r
    (low, high), (c, d) = candidate\r
    u, v = to_latex(inside), to_latex(outside)\r
    given = rf"{to_latex(inner_bounds[0])} \\le {u} \\le {to_latex(inner_bounds[1])},\\ {to_latex(outer_bounds[0])} \\le {v} \\le {to_latex(outer_bounds[1])}"\r
    other = rf"{to_latex(low)} \\le {v} \\le {to_latex(high)},\\ {to_latex(c)} \\le {u} \\le {to_latex(d)}"\r
    return make_step(\r
        "Reverse the order of integration",\r
        rf"Integrating with respect to \${u}$ first needs a function with no antiderivative made of "\r
        rf"elementary functions. So describe the same region the other way: \${given}$ is also "\r
        rf"\${other}$. Integrating with respect to \${v}$ first makes it possible.",\r
        [\r
            to_latex(sympy.Integral(function, (inside, *inner_bounds), (outside, *outer_bounds))),\r
            to_latex(sympy.Integral(function, (outside, low, high), (inside, c, d))),\r
        ],\r
    )\r
`,"./python/mathlab/riemann.py":`"""The double-integrals lesson picture: a Riemann sum of boxes under z = f(x, y).\r
\r
The rectangle [a, b] × [c, d] is cut into m × n small rectangles. Each one\r
gets a box whose height is f at a sample point in it, and the boxes' total\r
volume approximates the double integral, which SymPy computes exactly.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.checks import numeric_function, plot_value\r
from mathlab.definite import parse_bound\r
from mathlab.expressions import X, Y, InputError, to_latex\r
\r
# Where in each small rectangle f is sampled, as fractions of its width and height.\r
SAMPLE_POINTS = {"lower-left": (0, 0), "midpoint": (0.5, 0.5), "upper-right": (1, 1)}\r
MAX_DIVISIONS = 16\r
SURFACE_POINT_COUNT = 31\r
\r
\r
def parse_rectangle(texts):\r
    """[a, b, c, d] as LaTeX, for the rectangle a ≤ x ≤ b, c ≤ y ≤ d."""\r
    if not (isinstance(texts, list) and len(texts) == 4):\r
        raise InputError("Enter the rectangle as four numbers: a, b, c, and d.")\r
    names = ("x lower", "x upper", "y lower", "y upper")\r
    bounds = [parse_bound(text, name) for text, name in zip(texts, names)]\r
    if any(bound.is_infinite for bound in bounds):\r
        raise InputError("The rectangle must be finite.")\r
    a, b, c, d = bounds\r
    if not ((b - a).is_positive and (d - c).is_positive):\r
        raise InputError("Each lower bound of the rectangle must be less than its upper bound.")\r
    return bounds\r
\r
\r
def parse_divisions(raw):\r
    if not (\r
        isinstance(raw, list)\r
        and len(raw) == 2\r
        and all(isinstance(value, int) and not isinstance(value, bool) for value in raw)\r
        and all(1 <= value <= MAX_DIVISIONS for value in raw)\r
    ):\r
        raise InputError(f"Cut each side into 1 to {MAX_DIVISIONS} pieces.")\r
    return raw\r
\r
\r
def edges(low, high, count):\r
    return [float(low + (high - low) * index / count) for index in range(count + 1)]\r
\r
\r
def riemann_sum(function, rectangle_texts, divisions, sample):\r
    if function.free_symbols - {X, Y}:\r
        raise InputError("The picture needs numbers, so use only x and y here.")\r
    if sample not in SAMPLE_POINTS:\r
        raise InputError("Choose where to sample f: lower-left corner, midpoint, or upper-right corner.")\r
    a, b, c, d = parse_rectangle(rectangle_texts)\r
    m, n = parse_divisions(divisions)\r
    as_numeric = numeric_function(function, (X, Y))\r
    x_edges, y_edges = edges(a, b, m), edges(c, d, n)\r
    s, t = SAMPLE_POINTS[sample]\r
    sample_x = [x_edges[i] + s * (x_edges[i + 1] - x_edges[i]) for i in range(m)]\r
    sample_y = [y_edges[j] + t * (y_edges[j + 1] - y_edges[j]) for j in range(n)]\r
\r
    # One row of box heights per strip in y, like the surface rows.\r
    heights = [\r
        [plot_value(lambda x=x, y=y: as_numeric(mpmath.mpf(x), mpmath.mpf(y))) for x in sample_x]\r
        for y in sample_y\r
    ]\r
    if any(height is None for row in heights for height in row):\r
        raise InputError("f isn't defined at every sample point, so the boxes can't be drawn.")\r
    box_area = float((b - a) * (d - c)) / (m * n)\r
    total = box_area * sum(sum(row) for row in heights)\r
\r
    exact = sympy.integrate(function, (X, a, b), (Y, c, d))\r
    exact_value = plot_value(lambda: sympy.N(exact, 20))\r
    if exact_value is None:\r
        raise InputError("The double integral over this rectangle has no finite value.")\r
\r
    xs, ys = edges(a, b, SURFACE_POINT_COUNT - 1), edges(c, d, SURFACE_POINT_COUNT - 1)\r
    surface = [[plot_value(lambda x=x, y=y: as_numeric(mpmath.mpf(x), mpmath.mpf(y))) for x in xs] for y in ys]\r
    return {\r
        "ok": True,\r
        "operation": "riemann",\r
        "sample": sample,\r
        "xEdges": x_edges,\r
        "yEdges": y_edges,\r
        "sampleX": sample_x,\r
        "sampleY": sample_y,\r
        "heights": heights,\r
        "boxArea": box_area,\r
        "sum": total,\r
        "exact": exact_value,\r
        "exactLatex": to_latex(exact),\r
        "surface": {"x": xs, "y": ys, "z": surface},\r
    }\r
`,"./python/mathlab/solid.py":`"""The triple-integrals lesson picture: a solid E, a slice of it, and a line\r
through the slice.\r
\r
The solid is given as a triple integral's bounds. Fixing the outermost\r
variable cuts a slice; fixing the middle variable too leaves a line across\r
the slice. With f = 1, the innermost integral is the line's length, the\r
middle integral is the slice's area, and the outermost integral is the\r
solid's volume. Every slider position is computed here at once, so moving\r
a slider needs no new request.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.checks import numeric_function\r
from mathlab.expressions import X, Y, Z, InputError, to_latex\r
from mathlab.region import real_number\r
from mathlab.triple import ORDERS, iterated_triple_integral, parse_bounds\r
\r
# Slider positions: the outermost variable takes OUTER_STEPS + 1 values, and\r
# the middle variable MIDDLE_STEPS + 1 values across each slice.\r
OUTER_STEPS = 20\r
MIDDLE_STEPS = 20\r
# Grid points along each side of the boundary surfaces.\r
SURFACE_POINTS = 25\r
DIGITS = 5\r
\r
\r
def as_float(compute):\r
    """compute()'s value as a float, or None where it has no real value."""\r
    try:\r
        value = real_number(mpmath.mpmathify(compute()))\r
    except Exception:  # Undefined points raise many error types; all mean "no value here".\r
        return None\r
    if isinstance(value, mpmath.mpc) or not mpmath.isfinite(value):\r
        return None\r
    # Rounded, which keeps the reply small; the picture needs no more digits.\r
    return round(float(value), DIGITS)\r
\r
\r
def fractions(steps):\r
    return [index / steps for index in range(steps + 1)]\r
\r
\r
class Solid:\r
    """The bounds as numeric functions, and a way to place a point\r
    (outer, middle, inner) at its (x, y, z) coordinates. In cylindrical or\r
    spherical coordinates, xyz gives x, y, and z in terms of the variables."""\r
\r
    def __init__(self, variables, bounds, xyz=None):\r
        inner, middle, outer = variables\r
        self.inner_low, self.inner_high = (numeric_function(b, (middle, outer)) for b in bounds[0])\r
        self.middle_low, self.middle_high = (numeric_function(b, (outer,)) for b in bounds[1])\r
        self.outer_low, self.outer_high = (float(sympy.N(b)) for b in bounds[2])\r
        # Where each of x, y, z sits in (outer, middle, inner), when they are the variables.\r
        self.axis = None if xyz else [(outer, middle, inner).index(symbol) for symbol in (X, Y, Z)]\r
        self.to_xyz = sympy.lambdify((outer, middle, inner), xyz, modules="math") if xyz else None\r
\r
    def outer_at(self, s):\r
        return self.outer_low + s * (self.outer_high - self.outer_low)\r
\r
    def middle_at(self, o, t):\r
        low = as_float(lambda: self.middle_low(o))\r
        high = as_float(lambda: self.middle_high(o))\r
        if low is None or high is None:\r
            return None\r
        return low + t * (high - low)\r
\r
    def inner_range(self, m, o):\r
        if m is None:\r
            return None, None\r
        return as_float(lambda: self.inner_low(m, o)), as_float(lambda: self.inner_high(m, o))\r
\r
    def place(self, o, m, n):\r
        """(x, y, z) for the point whose outer, middle, and inner values are o, m, n."""\r
        values = (o, m, n)\r
        if None in values:\r
            return None, None, None\r
        if self.to_xyz is not None:\r
            return tuple(round(float(value), DIGITS) for value in self.to_xyz(*values))\r
        return tuple(round(values[index], DIGITS) for index in self.axis)\r
\r
\r
def grid(solid, point_at):\r
    """A parametric surface: point_at(u, v) over [0, 1]², as x, y, z rows."""\r
    rows = [[point_at(u, v) for u in fractions(SURFACE_POINTS - 1)] for v in fractions(SURFACE_POINTS - 1)]\r
    return {\r
        name: [[point[index] for point in row] for row in rows]\r
        for index, name in enumerate(("x", "y", "z"))\r
    }\r
\r
\r
def boundary(solid):\r
    """The solid's surface: its bottom and top (innermost bounds), and walls\r
    standing on the four edges of the region the middle and outer bounds trace."""\r
\r
    def on_region(s, t, w=None, level=None):\r
        o = solid.outer_at(s)\r
        m = solid.middle_at(o, t)\r
        low, high = solid.inner_range(m, o)\r
        if low is None or high is None:\r
            return None, None, None\r
        n = {"bottom": low, "top": high}.get(level, None if w is None else low + w * (high - low))\r
        return solid.place(o, m, n)\r
\r
    return [\r
        grid(solid, lambda s, t: on_region(s, t, level="bottom")),\r
        grid(solid, lambda s, t: on_region(s, t, level="top")),\r
        grid(solid, lambda s, w: on_region(s, 0, w)),\r
        grid(solid, lambda s, w: on_region(s, 1, w)),\r
        grid(solid, lambda t, w: on_region(0, t, w)),\r
        grid(solid, lambda t, w: on_region(1, t, w)),\r
    ]\r
\r
\r
def solid_graph(function, variables, bounds, xyz=None):\r
    """The Solver's graph of a triple integral: the solid's faces in x, y, and\r
    z, with f(x, y, z) at every point of them (None where f is undefined)."""\r
    solid = Solid(variables, bounds, xyz)\r
    f = numeric_function(function, (X, Y, Z))\r
\r
    def f_at(x, y, z):\r
        if None in (x, y, z):\r
            return None\r
        return as_float(lambda: f(mpmath.mpf(x), mpmath.mpf(y), mpmath.mpf(z)))\r
\r
    faces = []\r
    for face in boundary(solid):\r
        rows = zip(face["x"], face["y"], face["z"])\r
        faces.append({**face, "f": [[f_at(*point) for point in zip(*row)] for row in rows]})\r
    return {"faces": faces}\r
\r
\r
def solid_picture(order, bound_texts):\r
    if order not in ORDERS:\r
        raise InputError("Choose the order of integration, such as dz dy dx.")\r
    variables = ORDERS[order]\r
    bounds = parse_bounds(variables, bound_texts)\r
    _, _, (line_length, slice_area, volume) = iterated_triple_integral(sympy.Integer(1), variables, bounds)\r
    _, middle, outer = variables\r
    length_at = numeric_function(line_length, (middle, outer))\r
    area_at = numeric_function(slice_area, (outer,))\r
    solid = Solid(variables, bounds)\r
\r
    positions = []\r
    for s in fractions(OUTER_STEPS):\r
        o = solid.outer_at(s)\r
        lines = []\r
        for t in fractions(MIDDLE_STEPS):\r
            m = solid.middle_at(o, t)\r
            low, high = solid.inner_range(m, o)\r
            lines.append(\r
                {\r
                    "middle": None if m is None else round(m, DIGITS),\r
                    "ends": [list(solid.place(o, m, low)), list(solid.place(o, m, high))],\r
                    "length": as_float(lambda m=m: length_at(m, o)) if m is not None else None,\r
                }\r
            )\r
        # The slice: the region the lines sweep, as two rows (their low and high ends).\r
        slice_surface = {\r
            name: [[line["ends"][end][index] for line in lines] for end in (0, 1)]\r
            for index, name in enumerate(("x", "y", "z"))\r
        }\r
        positions.append(\r
            {\r
                "outer": round(o, DIGITS),\r
                "area": as_float(lambda: area_at(o)),\r
                "slice": slice_surface,\r
                "lines": lines,\r
            }\r
        )\r
\r
    volume_value = as_float(lambda: sympy.N(volume, 20))\r
    if volume_value is None:\r
        raise InputError("This solid's volume has no finite value.")\r
    return {\r
        "ok": True,\r
        "operation": "solid",\r
        "variables": [str(variable) for variable in variables],\r
        "surfaces": boundary(solid),\r
        "positions": positions,\r
        "volume": volume_value,\r
        "volumeLatex": to_latex(volume),\r
    }\r
`,"./python/mathlab/space_curves.py":`"""Space curves: vector functions r(t) = ⟨x(t), y(t), z(t)⟩.\r
\r
The velocity r'(t) points along the curve, and its length is the speed.\r
Dividing by the speed gives the unit tangent T; the arc length integrates\r
the speed (with the same exact-or-numerical approach as plane curves); and\r
the curvature κ = |r' × r''| / |r'|³ measures how fast T turns per unit of\r
length. The unit normal N points the way the curve bends.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.checks import numeric_function\r
from mathlab.curves import arc_length, latex_value, numerical_integral, parse_curve_function, parse_interval\r
from mathlab.definite import parse_bound\r
from mathlab.expressions import T, InputError, to_latex\r
from mathlab.progress import report\r
from mathlab.region import real_number\r
from mathlab.steps import make_step, separate\r
from mathlab.vectors import vector_latex\r
\r
GRAPH_POINTS = 401\r
TRACE_STEPS = 120\r
\r
\r
def build_space_curve(x, y, z, interval, at=None):\r
    velocity = sympy.Matrix([sympy.diff(component, T) for component in (x, y, z)])\r
    return {\r
        "kind": "space",\r
        "parameter": T,\r
        "position": sympy.Matrix([x, y, z]),\r
        "velocity": velocity,\r
        "acceleration": velocity.diff(T),\r
        "dxdt": velocity[0],\r
        "dydt": velocity[1],\r
        "dzdt": velocity[2],\r
        "interval": interval,\r
        "at": at,\r
    }\r
\r
\r
def space_curve_from_request(request):\r
    x, y, z = (\r
        parse_curve_function(request.get(key), name, T)\r
        for key, name in (("xExpression", "x(t)"), ("yExpression", "y(t)"), ("zExpression", "z(t)"))\r
    )\r
    low, high = parse_interval(request.get("lower"), request.get("upper"), T)\r
    at = None\r
    at_text = request.get("at")\r
    if isinstance(at_text, str) and at_text.strip():\r
        at = parse_bound(at_text, "point's t")\r
        if at.is_infinite:\r
            raise InputError("The point's t must be a number.")\r
    return build_space_curve(x, y, z, (low, high), at)\r
\r
\r
# Expressions with more operations than this aren't simplified: on formulas\r
# like the curvature of a curve with e^t and sin 2t, SymPy takes many seconds\r
# and finds little shorter. Textbook curves give small expressions, which are,\r
# and so are plain numbers (values at one point), which simplify quickly.\r
SIMPLIFY_LIMIT = 30\r
\r
\r
def tidy(expression):\r
    if expression.free_symbols and sympy.count_ops(expression) > SIMPLIFY_LIMIT:\r
        return expression\r
    return sympy.simplify(expression)\r
\r
\r
def magnitude(vector):\r
    return sympy.sqrt(tidy(vector.dot(vector)))\r
\r
\r
def simplified(vector):\r
    return vector.applyfunc(tidy)\r
\r
\r
def velocity_steps(curve):\r
    """r'(t), r''(t), and the speed |r'(t)|: the steps and the results."""\r
    velocity, acceleration = curve["velocity"], curve["acceleration"]\r
    speed = tidy(magnitude(velocity))\r
    curve["speed"] = speed\r
    steps = [\r
        make_step(\r
            "Velocity",\r
            r"Differentiate each component: the derivative of a vector function is the vector of "\r
            r"its components' derivatives. It points along the curve, in the direction of motion.",\r
            [rf"\\mathbf{{r}}'(t) = {vector_latex(velocity)}"],\r
        ),\r
        make_step(\r
            "Speed",\r
            r"The speed is the length of the velocity vector, $|\\mathbf{r}'(t)| = \\sqrt{x'^2 + y'^2 + z'^2}$.",\r
            [rf"|\\mathbf{{r}}'(t)| = \\sqrt{{{to_latex(sympy.expand(velocity.dot(velocity)))}}}", to_latex(speed)],\r
        ),\r
    ]\r
    results = [\r
        {"label": "Velocity", "latex": rf"\\mathbf{{r}}'(t) = {vector_latex(velocity)}"},\r
        {"label": "Speed", "latex": rf"|\\mathbf{{r}}'(t)| = {to_latex(speed)}"},\r
        {"label": "Acceleration", "latex": rf"\\mathbf{{r}}''(t) = {vector_latex(acceleration)}"},\r
    ]\r
    return steps, results\r
\r
\r
def curvature_steps(curve):\r
    """The curvature κ(t): its step, its result, and its value as a function of t."""\r
    velocity, acceleration, speed = curve["velocity"], curve["acceleration"], curve["speed"]\r
    cross = simplified(velocity.cross(acceleration))\r
    cross_length = tidy(magnitude(cross))\r
    curvature = tidy(cross_length / speed**3)\r
    step = make_step(\r
        "Curvature",\r
        r"Curvature measures how fast the direction turns per unit of length: "\r
        r"$\\kappa = \\left|\\frac{d\\mathbf{T}}{ds}\\right|$. In terms of $t$ it is "\r
        r"$\\kappa = \\frac{|\\mathbf{r}' \\times \\mathbf{r}''|}{|\\mathbf{r}'|^3}$: the cross product "\r
        r"keeps the part of the acceleration that turns the curve and drops the part that only "\r
        r"changes the speed.",\r
        [\r
            separate(\r
                rf"\\mathbf{{r}}' \\times \\mathbf{{r}}'' = {vector_latex(cross)}",\r
                rf"\\kappa(t) = \\frac{{|\\mathbf{{r}}' \\times \\mathbf{{r}}''|}}{{|\\mathbf{{r}}'|^3}} = "\r
                rf"\\frac{{{to_latex(cross_length)}}}{{\\left({to_latex(speed)}\\right)^3}} = "\r
                rf"{to_latex(curvature)}",\r
            )\r
        ],\r
    )\r
    curve["curvature"] = curvature\r
    return step, {"label": "Curvature", "latex": rf"\\kappa(t) = {to_latex(curvature)}"}\r
\r
\r
def point_steps(curve):\r
    """At the chosen t: the point, T, κ, and N. Steps and results."""\r
    at = curve["at"]\r
    at_text = rf"t = {to_latex(at)}"\r
    point = simplified(curve["position"].subs(T, at))\r
    velocity = simplified(curve["velocity"].subs(T, at))\r
    acceleration = simplified(curve["acceleration"].subs(T, at))\r
    speed = tidy(magnitude(velocity))\r
    curve["point"] = (point, velocity, None)\r
    results = [{"label": "Point", "latex": rf"\\mathbf{{r}}({to_latex(at)}) = {vector_latex(point)}"}]\r
    if speed == 0:\r
        step = make_step(\r
            "Unit tangent vector",\r
            rf"The velocity is $\\mathbf{{0}}$ at \${at_text}$: the point stops for an instant, so it "\r
            r"has no direction there, and $\\mathbf{T}$, $\\kappa$, and $\\mathbf{N}$ aren't defined.",\r
            [rf"\\mathbf{{r}}'({to_latex(at)}) = \\mathbf{{0}}"],\r
        )\r
        results.append({"label": "Unit tangent", "latex": r"\\text{undefined: } \\mathbf{r}' = \\mathbf{0}"})\r
        return [step], results\r
    tangent = simplified(velocity / speed)\r
    steps = [\r
        make_step(\r
            "Unit tangent vector",\r
            r"Divide the velocity by its length, which keeps its direction and makes its length 1: "\r
            r"$\\mathbf{T} = \\frac{\\mathbf{r}'}{|\\mathbf{r}'|}$.",\r
            [\r
                separate(\r
                    rf"\\mathbf{{r}}'({to_latex(at)}) = {vector_latex(velocity)}, \\quad |\\mathbf{{r}}'({to_latex(at)})| = {to_latex(speed)}",\r
                    rf"\\mathbf{{T}}({to_latex(at)}) = {vector_latex(tangent)}",\r
                )\r
            ],\r
        )\r
    ]\r
    results.append({"label": "Unit tangent", "latex": rf"\\mathbf{{T}}({to_latex(at)}) = {vector_latex(tangent)}"})\r
    curvature = sympy.simplify(curve["curvature"].subs(T, at))\r
    steps.append(\r
        make_step(\r
            "Curvature at a point",\r
            rf"Put \${to_latex(at)}$ in for $t$ in $\\kappa(t)$. The circle that fits the curve best "\r
            r"here, the osculating circle, has radius $\\frac{1}{\\kappa}$.",\r
            [rf"\\kappa({to_latex(at)}) = {latex_value(curvature)}"],\r
        )\r
    )\r
    results.append({"label": "Curvature at the point", "latex": rf"\\kappa({to_latex(at)}) = {latex_value(curvature)}"})\r
    # The part of the acceleration across the direction of motion turns the\r
    # curve, and it points along N.\r
    across = simplified(acceleration - acceleration.dot(tangent) * tangent)\r
    across_length = tidy(magnitude(across))\r
    if across_length == 0:\r
        steps.append(\r
            make_step(\r
                "Unit normal vector",\r
                r"The curvature is $0$ here: the curve is straight for an instant, so it doesn't "\r
                r"bend toward any side, and $\\mathbf{N}$ isn't defined.",\r
                [],\r
            )\r
        )\r
        results.append({"label": "Unit normal", "latex": r"\\text{undefined: } \\kappa = 0"})\r
        return steps, results\r
    normal = simplified(across / across_length)\r
    curve["point"] = (point, velocity, normal)\r
    steps.append(\r
        make_step(\r
            "Unit normal vector",\r
            r"$\\mathbf{N} = \\frac{\\mathbf{T}'}{|\\mathbf{T}'|}$ points the way the curve bends. It is "\r
            r"also the direction of the part of the acceleration perpendicular to the motion, "\r
            r"$\\mathbf{r}'' - (\\mathbf{r}'' \\cdot \\mathbf{T})\\mathbf{T}$, which is easier to compute "\r
            r"at one point.",\r
            [\r
                separate(\r
                    rf"\\mathbf{{r}}'' - (\\mathbf{{r}}'' \\cdot \\mathbf{{T}})\\mathbf{{T}} = {vector_latex(across)}",\r
                    rf"\\mathbf{{N}}({to_latex(at)}) = {vector_latex(normal)}",\r
                )\r
            ],\r
        )\r
    )\r
    results.append({"label": "Unit normal", "latex": rf"\\mathbf{{N}}({to_latex(at)}) = {vector_latex(normal)}"})\r
    return steps, results\r
\r
\r
def numeric_value(function, point):\r
    try:\r
        value = real_number(mpmath.mpmathify(function(mpmath.mpf(point))))\r
    except Exception:  # Undefined points raise many error types; all mean "no value".\r
        return None\r
    if isinstance(value, mpmath.mpc) or not mpmath.isfinite(value):\r
        return None\r
    return round(float(value), 6)\r
\r
\r
def curve_points(curve, count):\r
    """count parameter values across the interval, and the curve's x, y, z there."""\r
    low, high = (float(sympy.N(bound)) for bound in curve["interval"])\r
    parameters = [low + (high - low) * index / (count - 1) for index in range(count)]\r
    functions = [numeric_function(component, (T,)) for component in curve["position"]]\r
    return parameters, [[numeric_value(function, t) for t in parameters] for function in functions]\r
\r
\r
def graph_samples(curve):\r
    _, (xs, ys, zs) = curve_points(curve, GRAPH_POINTS)\r
    graph = {"x": xs, "y": ys, "z": zs, "point": None, "tangent": None, "normal": None}\r
    if curve.get("point"):\r
        point, velocity, normal = curve["point"]\r
        graph["point"] = [float(sympy.N(component)) for component in point]\r
        speed = float(sympy.N(magnitude(velocity)))\r
        if speed > 0:\r
            graph["tangent"] = [float(sympy.N(component)) / speed for component in velocity]\r
        if normal is not None:\r
            graph["normal"] = [float(sympy.N(component)) for component in normal]\r
    return graph\r
\r
\r
def analyze_space_curve(request):\r
    curve = space_curve_from_request(request)\r
    low, high = curve["interval"]\r
    report("Finding the velocity…")\r
    steps, results = velocity_steps(curve)\r
    report("Finding the curvature…")\r
    curvature_step, curvature_result = curvature_steps(curve)\r
    steps.append(curvature_step)\r
    results.append(curvature_result)\r
    if curve["at"] is not None:\r
        point_step_list, point_results = point_steps(curve)\r
        steps.extend(point_step_list)\r
        results.extend(point_results)\r
    report("Finding the arc length…")\r
    length_step, length_result, length_check, _ = arc_length(curve)\r
    steps.append(length_step)\r
    results.append(length_result)\r
    position = curve["position"]\r
    return {\r
        "ok": True,\r
        "operation": "space",\r
        "curveLatex": rf"\\mathbf{{r}}(t) = {vector_latex(position)}, \\quad {to_latex(low)} \\le t \\le {to_latex(high)}",\r
        "results": results,\r
        "checks": [{"label": "Arc length", "check": length_check}],\r
        "steps": steps,\r
        "graph": graph_samples(curve),\r
    }\r
\r
\r
def space_trace(request):\r
    """The lesson picture: for TRACE_STEPS + 1 values of t, the point, T, N,\r
    the curvature, and the length so far, all computed numerically."""\r
    curve = space_curve_from_request(request)\r
    velocity, acceleration = curve["velocity"], curve["acceleration"]\r
    velocity_at = [numeric_function(component, (T,)) for component in velocity]\r
    acceleration_at = [numeric_function(component, (T,)) for component in acceleration]\r
    speed = numeric_function(magnitude(velocity), (T,))\r
    parameters, (xs, ys, zs) = curve_points(curve, TRACE_STEPS + 1)\r
    samples = []\r
    length = 0.0\r
    for index, t in enumerate(parameters):\r
        if index > 0:\r
            length += float(numerical_integral(speed, [parameters[index - 1], t]) or 0)\r
        v = [numeric_value(function, t) for function in velocity_at]\r
        a = [numeric_value(function, t) for function in acceleration_at]\r
        sample = {"t": round(t, 6), "point": [xs[index], ys[index], zs[index]], "length": round(length, 6)}\r
        sample.update(frame(v, a))\r
        samples.append(sample)\r
    _, (cx, cy, cz) = curve_points(curve, GRAPH_POINTS)\r
    return {"ok": True, "operation": "spaceTrace", "samples": samples, "curve": {"x": cx, "y": cy, "z": cz}}\r
\r
\r
def frame(v, a):\r
    """T, N, and κ from the velocity v and acceleration a at one point, as floats;\r
    None where they aren't defined."""\r
    empty = {"tangent": None, "normal": None, "curvature": None}\r
    if None in v or None in a:\r
        return empty\r
    speed = sum(c * c for c in v) ** 0.5\r
    if speed < 1e-12:\r
        return empty\r
    tangent = [c / speed for c in v]\r
    along = sum(ai * ti for ai, ti in zip(a, tangent))\r
    across = [ai - along * ti for ai, ti in zip(a, tangent)]\r
    across_length = sum(c * c for c in across) ** 0.5\r
    # κ = |v × a| / |v|³, and |v × a| = |v| times the part of a across v.\r
    curvature = across_length / speed**2\r
    normal = [c / across_length for c in across] if across_length > 1e-12 else None\r
    return {"tangent": rounded(tangent), "normal": rounded(normal), "curvature": round(curvature, 6)}\r
\r
\r
def rounded(vector):\r
    return None if vector is None else [round(component, 6) for component in vector]\r
`,"./python/mathlab/steps.py":`"""The step format shared by derivative and integral explanations.\r
\r
A step is a dict with the rule's name, a short explanation (text with inline\r
LaTeX between $ signs), the math it produces (LaTeX), and the steps it builds on.\r
"""\r
\r
\r
def separate(*equations):\r
    """Several different equations as one math part, each on its own line.\r
    make_step joins its parts with = signs, which is right for one chain of\r
    equal things but would make "dx = 1, dz = 2" read as dx = 1 = dz = 2."""\r
    return r"\\begin{gathered}" + r" \\\\ ".join(equations) + r"\\end{gathered}"\r
\r
\r
def equation_latex(parts):\r
    """Join parts with = signs. Chains of several = signs go one per line,\r
    aligned on the = signs, as in a written derivation."""\r
    if len(parts) <= 2:\r
        return " = ".join(parts)\r
    first, second, *rest = parts\r
    lines = [f"{first} &= {second}", *(f"&= {part}" for part in rest)]\r
    return r"\\begin{aligned}" + r" \\\\ ".join(lines) + r"\\end{aligned}"\r
\r
\r
def make_step(rule, explanation, math_parts, substeps=()):\r
    return {\r
        "rule": rule,\r
        "explanation": explanation,\r
        "math": equation_latex(math_parts),\r
        "substeps": [substep for substep in substeps if substep is not None],\r
    }\r
`,"./python/mathlab/stokes.py":`"""Stokes' theorem: the circulation of F around the boundary curve C of a\r
surface S equals the flux of its curl through S,\r
\r
    ∮_C F · dr = ∬_S (∇ × F) · dS,\r
\r
with C traced so that, walking along it with your head along the normal, S\r
is on your left (the right-hand rule), and F smooth on all of S.\r
\r
S is a parametric surface r(u, v) over a rectangle, oriented by r_u × r_v.\r
Its boundary is the rectangle's four edges carried onto the surface,\r
counterclockwise in the (u, v) plane, which is the orientation Stokes'\r
theorem needs. Edges that shrink to a point, like a sphere's pole, are left\r
out, and so are two edges that are the same curve traced both ways, like the\r
seam where v = 0 and v = 2π meet.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.curl_div import curl, parse_field\r
from mathlab.curves import latex_value, numerical_integral\r
from mathlab.expressions import T, U, V, X, Y, Z, InputError, to_latex\r
from mathlab.line_integrals import (\r
    GRAPH_POINTS,\r
    along_curve,\r
    curve_samples,\r
    defined_everywhere,\r
    gentle,\r
    independent_integrand,\r
    integrate_along,\r
    parenthesized,\r
)\r
from mathlab.progress import report\r
from mathlab.steps import make_step\r
from mathlab.surfaces import independent_value, normal_arrows, parse_surface, solve_surface, surface_grid\r
from mathlab.vectors import vector_latex\r
\r
CHECK_DIGITS = 15\r
CHECK_TOLERANCE = mpmath.mpf("1e-8")\r
SURFACE_GRID = 31\r
# The lesson picture: caps z = h(1 - x² - y²) over the unit disk.\r
CAP_HEIGHTS = [round(-1.5 + 0.25 * index, 2) for index in range(13)]\r
CAP_GRID = 25\r
\r
\r
def boundary_edges(position, u_bounds, v_bounds):\r
    """The boundary curve, piece by piece: (name, position r(t), interval),\r
    counterclockwise around the (u, v) rectangle."""\r
    (a, b), (c, d) = u_bounds, v_bounds\r
    edges = [\r
        ("v", c, position.subs({U: T, V: c}, simultaneous=True), (a, b)),\r
        ("u", b, position.subs({U: b, V: T}, simultaneous=True), (c, d)),\r
        ("v", d, position.subs({U: T, V: d}, simultaneous=True), (b, a)),\r
        ("u", a, position.subs({U: a, V: T}, simultaneous=True), (d, c)),\r
    ]\r
    edges = [(name, value, curve.applyfunc(sympy.simplify), interval) for name, value, curve, interval in edges]\r
    # Opposite edges that are the same curve are traced in opposite\r
    # directions, so their integrals cancel.\r
    cancelled = set()\r
    for first, second in ((0, 2), (1, 3)):\r
        if (edges[first][2] - edges[second][2]).applyfunc(sympy.simplify) == sympy.zeros(3, 1):\r
            cancelled |= {first, second}\r
    kept = []\r
    for index, (name, value, curve, interval) in enumerate(edges):\r
        if index in cancelled:\r
            continue\r
        if curve.diff(T).applyfunc(sympy.simplify) == sympy.zeros(3, 1):\r
            continue  # A single point, like a sphere's pole.\r
        kept.append((f"{name} = {sympy.sstr(value).replace('*', '').replace('pi', 'π')}", curve, interval))\r
    return kept\r
\r
\r
def edge_step(number, name, field, curve, interval):\r
    """∫ F · dr along one edge: the step, the exact value (or None), and the\r
    numerical value."""\r
    low, high = interval\r
    velocity = curve.diff(T)\r
    on_curve = along_curve(field, (X, Y, Z), curve).applyfunc(gentle)\r
    integrand = gentle(sympy.expand(on_curve.dot(velocity)))\r
    direction = "increasing" if (high - low).is_positive else "decreasing"\r
    explanation = (\r
        rf"The edge \${name.replace('π', r'\\pi')}$ of the parameter rectangle: $\\mathbf{{r}}(t) = "\r
        rf"{vector_latex(curve)}$, with $t$ {direction} from \${to_latex(low)}$ to \${to_latex(high)}$, which "\r
        r"goes around the rectangle counterclockwise. Then $\\mathbf{F}(\\mathbf{r}(t)) \\cdot \\mathbf{r}'(t)$ is "\r
        r"the integrand."\r
    )\r
    piece = rf"\\int_{{C_{number}}} \\mathbf{{F}} \\cdot d\\mathbf{{r}}"\r
    if integrand == 0:\r
        return make_step(f"Around the edge {name}", explanation, [piece, "0"]), sympy.Integer(0), mpmath.mpf(0)\r
    report(f"Integrating along the edge {name}…")\r
    substeps, value, numeric = integrate_along(integrand, interval)\r
    shown = latex_value(value) if value is not None else rf"\\approx {mpmath.nstr(numeric, 10)}"\r
    step = make_step(\r
        f"Around the edge {name}",\r
        explanation,\r
        [piece, to_latex(sympy.Integral(integrand, (T, low, high))), shown],\r
        substeps,\r
    )\r
    return step, value, numeric\r
\r
\r
def line_side(field, edges):\r
    steps, values, numerics = [], [], []\r
    for number, (name, curve, interval) in enumerate(edges, start=1):\r
        step, value, numeric = edge_step(number, name, field, curve, interval)\r
        steps.append(step)\r
        values.append(value)\r
        numerics.append(numeric)\r
    exact = None if any(value is None for value in values) else sympy.simplify(sum(values))\r
    numeric = None if any(value is None for value in numerics) else sum(numerics)\r
    symbol = r"\\oint_C \\mathbf{F} \\cdot d\\mathbf{r}"\r
    if exact is not None:\r
        added = " + ".join(parenthesized(value) for value in values)\r
        math = [symbol, *([added] if len(values) > 1 else []), latex_value(exact)]\r
    else:\r
        math = [rf"{symbol} \\approx {mpmath.nstr(numeric, 10)}"]\r
    count = len(edges)\r
    step = make_step(\r
        "Line integral around the boundary",\r
        (\r
            rf"The other side: $C$, the boundary of $S$, is made of {count} pieces. Integrate "\r
            r"$\\mathbf{F} \\cdot d\\mathbf{r}$ along each and add."\r
            if count > 1\r
            else r"The other side: $C$, the boundary of $S$, is one piece. Integrate "\r
            r"$\\mathbf{F} \\cdot d\\mathbf{r}$ along it."\r
        ),\r
        math,\r
        steps,\r
    )\r
    return step, exact, numeric\r
\r
\r
def line_numeric(field, edges, method="tanh-sinh"):\r
    """∮ F · dr computed numerically from the typed field, or None."""\r
    total = mpmath.mpf(0)\r
    for _, curve, interval in edges:\r
        value = numerical_integral(independent_integrand("vector", field, (X, Y, Z), curve), list(interval), method)\r
        if value is None:\r
            return None\r
        total += value\r
    return total\r
\r
\r
def agrees(first, second):\r
    with mpmath.workdps(CHECK_DIGITS):\r
        expected = mpmath.mpf(str(sympy.N(first, CHECK_DIGITS))) if isinstance(first, sympy.Basic) else first\r
        return abs(second - expected) <= CHECK_TOLERANCE * max(1, abs(expected))\r
\r
\r
def shown_number(value):\r
    return mpmath.nstr(value, 10).removesuffix(".0")\r
\r
\r
def value_check(exact, numeric, other, what):\r
    """exact (or None) against numeric, computed independently; other is a\r
    second numerical method, used when there is no exact value."""\r
    if numeric is None:\r
        return {"status": "unchecked", "detail": f"The {what} couldn't be checked numerically."}\r
    if exact is not None:\r
        if agrees(exact, numeric):\r
            return {\r
                "status": "verified",\r
                "detail": f"Computing the {what} numerically, straight from what you typed, gives "\r
                f"\${shown_number(numeric)}$, matching the exact answer.",\r
            }\r
        return {\r
            "status": "failed",\r
            "detail": f"Computing the {what} numerically gives \${shown_number(numeric)}$, which doesn't match. "\r
            "Treat this answer with caution.",\r
        }\r
    if other is not None and agrees(numeric, other):\r
        return {\r
            "status": "numerical",\r
            "detail": f"There is no exact form, so the {what} was computed numerically: two different methods "\r
            f"(Gauss–Legendre and tanh-sinh quadrature) agree on \${shown_number(numeric)}$.",\r
        }\r
    return {\r
        "status": "unchecked",\r
        "detail": f"There is no exact form for the {what}, and two numerical methods didn't agree closely enough.",\r
    }\r
\r
\r
def comparison(field, surface_numeric, line_numeric_value, exact):\r
    """The last step, and the check that both sides agree (None when the\r
    theorem doesn't apply because F isn't defined everywhere on S). The sides\r
    are compared as computed numerically from the typed field; exact, when\r
    either side has an exact value, is what the step shows."""\r
    if (\r
        surface_numeric is not None\r
        and line_numeric_value is not None\r
        and agrees(surface_numeric, line_numeric_value)\r
    ):\r
        step = make_step(\r
            "Compare circulation and curl",\r
            r"The circulation around $C$ equals the flux of the curl through $S$, as Stokes' theorem says.",\r
            [\r
                r"\\oint_C \\mathbf{F} \\cdot d\\mathbf{r}",\r
                r"\\iint_S (\\nabla \\times \\mathbf{F}) \\cdot d\\mathbf{S}",\r
                latex_value(exact) if exact is not None else rf"\\approx {shown_number(line_numeric_value)}",\r
            ],\r
        )\r
        check = {\r
            "status": "verified",\r
            "detail": f"Both sides, each computed numerically from what you typed, are "\r
            f"\${shown_number(line_numeric_value)}$, as Stokes' theorem says.",\r
        }\r
        return step, check\r
    if not all(defined_everywhere(component) for component in field):\r
        step = make_step(\r
            "Compare circulation and curl",\r
            r"The two sides differ, so Stokes' theorem doesn't apply here: it needs $\\mathbf{F}$ with continuous "\r
            r"partial derivatives at every point of $S$, but $\\mathbf{F}$ isn't defined somewhere on $S$ (where a "\r
            r"denominator is $0$, for example). The line integral, computed directly, is the circulation.",\r
            [],\r
        )\r
        return step, None\r
    step = make_step(\r
        "Compare circulation and curl",\r
        r"The two sides should be equal by Stokes' theorem, but they differ. Treat these answers with caution.",\r
        [],\r
    )\r
    check = {\r
        "status": "failed",\r
        "detail": "The line integral doesn't match the flux of the curl. Treat this answer with caution.",\r
    }\r
    return step, check\r
\r
\r
def stokes(request):\r
    _, position, u_bounds, v_bounds, field = parse_surface({**request, "surfaceKind": "flux"})\r
    statement = make_step(\r
        "Stokes' theorem",\r
        r"$C$ is the boundary of the surface $S$, traced so that $S$ is on the left when you walk along $C$ "\r
        r"with your head pointing along the normal (the right-hand rule). The circulation around $C$ equals "\r
        r"the flux of the curl through $S$.",\r
        [r"\\oint_C \\mathbf{F} \\cdot d\\mathbf{r}", r"\\iint_S (\\nabla \\times \\mathbf{F}) \\cdot d\\mathbf{S}"],\r
    )\r
    rotation, curl_step = curl(field, (X, Y, Z))\r
    report("Finding the flux of the curl through the surface…")\r
    solved = solve_surface("flux", position, u_bounds, v_bounds, rotation, general=False)\r
    surface_exact = solved["value"]\r
    surface_numeric = independent_value("flux", position, rotation, u_bounds, v_bounds)\r
    surface_math = (\r
        [r"\\iint_S (\\nabla \\times \\mathbf{F}) \\cdot d\\mathbf{S}", latex_value(surface_exact)]\r
        if surface_exact is not None\r
        else [rf"\\iint_S (\\nabla \\times \\mathbf{{F}}) \\cdot d\\mathbf{{S}} \\approx {shown_number(surface_numeric)}"]\r
    )\r
    surface_step = make_step(\r
        "Flux of the curl through S",\r
        r"A surface integral of the field $\\nabla \\times \\mathbf{F}$, with the normal $\\mathbf{r}_u \\times \\mathbf{r}_v$.",\r
        surface_math,\r
        solved["steps"],\r
    )\r
    edges = boundary_edges(position, u_bounds, v_bounds)\r
    line_step, line_exact, line_numeric_value = line_side(field, edges)\r
    report("Checking the answer numerically…")\r
    line_independent = line_numeric(field, edges)\r
    if surface_exact is None and line_exact is not None and surface_numeric is not None:\r
        # The exact line integral, found separately, checks the decimal; a\r
        # second numerical method took 15 seconds on Stewart's hemisphere.\r
        surface_check = {\r
            "status": "verified" if agrees(line_exact, surface_numeric) else "failed",\r
            "detail": f"There is no exact form, so the flux of the curl was computed numerically: "\r
            f"\${shown_number(surface_numeric)}$, "\r
            + (\r
                "matching the exact line integral around $C$, found separately."\r
                if agrees(line_exact, surface_numeric)\r
                else "which doesn't match the line integral. Treat this answer with caution."\r
            ),\r
        }\r
    else:\r
        surface_check = value_check(\r
            surface_exact,\r
            surface_numeric,\r
            None\r
            if surface_exact is not None\r
            else independent_value("flux", position, rotation, u_bounds, v_bounds, "tanh-sinh"),\r
            "flux of the curl",\r
        )\r
    line_check = value_check(\r
        line_exact,\r
        line_independent,\r
        None if line_exact is not None else line_numeric(field, edges, "gauss-legendre"),\r
        "line integral",\r
    )\r
    compare_step, compare_check = comparison(\r
        field, surface_numeric, line_independent, line_exact if line_exact is not None else surface_exact\r
    )\r
    checks = [{"label": "Line integral", "check": line_check}, {"label": "Flux of the curl", "check": surface_check}]\r
    if compare_check is not None:\r
        checks.append({"label": "Stokes' theorem", "check": compare_check})\r
    line_shown = f"= {latex_value(line_exact)}" if line_exact is not None else rf"\\approx {shown_number(line_numeric_value)}"\r
    surface_shown = (\r
        f"= {latex_value(surface_exact)}" if surface_exact is not None else rf"\\approx {shown_number(surface_numeric)}"\r
    )\r
    curves = []\r
    for _, curve, interval in edges:\r
        _, coordinates = curve_samples(curve, interval, GRAPH_POINTS)\r
        curves.append(coordinates)\r
    return {\r
        "ok": True,\r
        "operation": "stokes",\r
        "problemLatex": rf"\\mathbf{{F}} = {vector_latex(field)}, \\quad S: \\mathbf{{r}}(u, v) = {vector_latex(position)}, "\r
        rf"\\quad {to_latex(u_bounds[0])} \\le u \\le {to_latex(u_bounds[1])}, \\quad {to_latex(v_bounds[0])} \\le v \\le "\r
        rf"{to_latex(v_bounds[1])}",\r
        "results": [\r
            {"label": "Line integral around C", "latex": rf"\\oint_C \\mathbf{{F}} \\cdot d\\mathbf{{r}} {line_shown}"},\r
            {\r
                "label": "Flux of the curl",\r
                "latex": rf"\\iint_S (\\nabla \\times \\mathbf{{F}}) \\cdot d\\mathbf{{S}} {surface_shown}",\r
            },\r
        ],\r
        "checks": checks,\r
        "steps": [statement, curl_step, surface_step, line_step, compare_step],\r
        "graph": {\r
            "surface": surface_grid(position, u_bounds, v_bounds, SURFACE_GRID),\r
            "normals": normal_arrows(solved["normal"], position, u_bounds, v_bounds),\r
            "boundary": curves,\r
        },\r
    }\r
\r
\r
# ------------------------------------------------------------------ the lesson picture\r
\r
\r
def cap_picture(request):\r
    """The lesson picture: caps z = h(1 - x² - y²) over the unit disk, all with\r
    the unit circle as their boundary. For each height h, the cap, (∇ × F) · n\r
    on it for coloring, and the flux of the curl through it; and the\r
    circulation around the circle, the same for every cap."""\r
    field, variables = parse_field(request.get("fieldLatex"))\r
    if len(variables) != 3:\r
        raise InputError("The picture is for fields in space.")\r
    height = sympy.Symbol("h", real=True)\r
    rho, theta = sympy.symbols("rho theta", real=True)\r
    cap = sympy.Matrix([rho * sympy.cos(theta), rho * sympy.sin(theta), height * (1 - rho**2)])\r
    normal = cap.diff(rho).cross(cap.diff(theta))\r
    rotation = curl(field, (X, Y, Z))[0]\r
    integrand = sympy.expand(rotation.subs({X: cap[0], Y: cap[1], Z: cap[2]}, simultaneous=True).dot(normal))\r
    flux = sympy.integrate(integrand, (rho, 0, 1), (theta, 0, 2 * sympy.pi))\r
    circle = sympy.Matrix([sympy.cos(T), sympy.sin(T), 0])\r
    work = sympy.simplify(along_curve(field, (X, Y, Z), circle).dot(circle.diff(T)))\r
    circulation = sympy.integrate(work, (T, 0, 2 * sympy.pi))\r
    if flux.has(sympy.Integral) or circulation.has(sympy.Integral):\r
        raise InputError("The picture needs a field whose integrals SymPy can do exactly.")\r
    unit = normal / sympy.sqrt(normal.dot(normal))\r
    color = sympy.lambdify(\r
        (height, rho, theta),\r
        rotation.subs({X: cap[0], Y: cap[1], Z: cap[2]}, simultaneous=True).dot(unit),\r
        modules="math",\r
    )\r
    rhos = [0.02 + 0.98 * i / (CAP_GRID - 1) for i in range(CAP_GRID)]\r
    thetas = [2 * mpmath.pi * j / (CAP_GRID - 1) for j in range(CAP_GRID)]\r
    positions = []\r
    for h in CAP_HEIGHTS:\r
        surface = {\r
            "x": [[round(r * float(mpmath.cos(t)), 6) for r in rhos] for t in thetas],\r
            "y": [[round(r * float(mpmath.sin(t)), 6) for r in rhos] for t in thetas],\r
            "z": [[round(h * (1 - r * r), 6) for r in rhos] for t in thetas],\r
        }\r
        positions.append(\r
            {\r
                "height": h,\r
                "surface": surface,\r
                "spin": [[round(float(color(h, r, float(t))), 6) for r in rhos] for t in thetas],\r
                "flux": round(float(flux.subs(height, h)), 6),\r
            }\r
        )\r
    return {\r
        "ok": True,\r
        "operation": "capPicture",\r
        "circulation": round(float(circulation), 6),\r
        "positions": positions,\r
    }\r
`,"./python/mathlab/surfaces.py":`"""Parametric surfaces r(u, v) = ⟨x(u, v), y(u, v), z(u, v)⟩ over a rectangle\r
a ≤ u ≤ b, c ≤ v ≤ d, and integrals over them.\r
\r
A small rectangle du by dv in the (u, v) plane is carried to a small patch on\r
the surface spanned by r_u du and r_v dv, a parallelogram of area\r
|r_u × r_v| du dv. So the surface area is ∬ |r_u × r_v| dA, a function's\r
integral is ∬_S f dS = ∬ f(r(u, v)) |r_u × r_v| dA, and the flux of a field\r
through the surface, with the normal r_u × r_v, is\r
∬_S F · dS = ∬ F(r(u, v)) · (r_u × r_v) dA.\r
\r
Each answer is checked by integrating numerically straight from the typed\r
surface, without the simplified formulas the steps use.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.curves import latex_value\r
from mathlab.definite import parse_bound\r
from mathlab.double import iterated_integral\r
from mathlab.expressions import U, V, X, Y, Z, InputError, to_latex\r
from mathlab.latex_input import latex_to_text\r
from mathlab.line_integrals import gentle\r
from mathlab.parsing import constants_in, parse_function\r
from mathlab.progress import report\r
from mathlab.steps import make_step, separate\r
from mathlab.tangent import only_variables\r
from mathlab.vectors import vector_latex\r
\r
KINDS = ("area", "scalar", "flux")\r
CHECK_DIGITS = 15\r
CHECK_TOLERANCE = mpmath.mpf("1e-9")\r
# Gauss-Legendre is fast on smooth integrands; when its error estimate is\r
# larger than this, tanh-sinh is used instead.\r
FAST_METHOD_TOLERANCE = mpmath.mpf("1e-10")\r
# Where signs are tested to remove absolute values, as fractions of each side.\r
SIGN_FRACTIONS = [sympy.Rational(index, 8) for index in range(1, 8)]\r
GRID = 41\r
NORMAL_GRID = 5\r
# The lesson picture: slider positions along each side of the rectangle.\r
PICTURE_STEPS = 12\r
\r
\r
def parse_coordinate(text, name):\r
    if not isinstance(text, str) or text.strip() == "":\r
        raise InputError(f"Enter {name}.")\r
    try:\r
        function = parse_function(latex_to_text(text), (U, V))\r
    except InputError as error:\r
        raise InputError(f"{name}: {error}") from error\r
    constants = constants_in(function, (U, V))\r
    if constants:\r
        raise InputError(\r
            f"{name} must use only u and v, so the answers are numbers. "\r
            f"Remove {', '.join(str(constant) for constant in constants)}."\r
        )\r
    return function\r
\r
\r
def parse_side(lower_text, upper_text, name):\r
    low, high = (parse_bound(text, f"{which} {name}") for text, which in ((lower_text, "lower"), (upper_text, "upper")))\r
    if low.is_infinite or high.is_infinite:\r
        raise InputError(f"The bounds for {name} must be finite.")\r
    if not sympy.simplify(high - low).is_positive:\r
        raise InputError(f"The lower bound for {name} must be less than the upper bound.")\r
    return low, high\r
\r
\r
def parse_surface(request):\r
    """The surface r(u, v), the bounds of u and v, and what to integrate."""\r
    position = sympy.Matrix(\r
        [\r
            parse_coordinate(request.get(key), name)\r
            for key, name in (("xExpression", "x(u, v)"), ("yExpression", "y(u, v)"), ("zExpression", "z(u, v)"))\r
        ]\r
    )\r
    u_bounds = parse_side(request.get("innerLower"), request.get("innerUpper"), "u")\r
    v_bounds = parse_side(request.get("lower"), request.get("upper"), "v")\r
    kind = request.get("surfaceKind")\r
    if kind not in KINDS:\r
        raise InputError("Choose the surface's area, the integral of a function f, or the flux of a field F.")\r
    integrand = None\r
    if kind == "scalar":\r
        text = request.get("expression")\r
        if not isinstance(text, str) or text.strip() == "":\r
            raise InputError("Enter the function f to integrate over the surface.")\r
        integrand = parse_function(latex_to_text(text), (X, Y, Z))\r
        only_variables(integrand, (X, Y, Z), "f")\r
    elif kind == "flux":\r
        texts = list(request.get("fieldLatex") or [])\r
        texts += [""] * (3 - len(texts))\r
        components = []\r
        for text, name in zip(texts[:3], ("P", "Q", "R")):\r
            if not isinstance(text, str) or text.strip() == "":\r
                raise InputError(f"Enter {name}.")\r
            component = parse_function(latex_to_text(text), (X, Y, Z))\r
            only_variables(component, (X, Y, Z), name)\r
            components.append(component)\r
        integrand = sympy.Matrix(components)\r
    if position.diff(U).applyfunc(sympy.simplify) == sympy.zeros(3, 1) or position.diff(V).applyfunc(\r
        sympy.simplify\r
    ) == sympy.zeros(3, 1):\r
        raise InputError("The surface must change with both u and v; otherwise it is a curve, not a surface.")\r
    return kind, position, u_bounds, v_bounds, integrand\r
\r
\r
def on_surface(expression, position):\r
    return expression.subs({X: position[0], Y: position[1], Z: position[2]}, simultaneous=True)\r
\r
\r
def sample_points(u_bounds, v_bounds):\r
    return [\r
        {U: u_bounds[0] + (u_bounds[1] - u_bounds[0]) * a, V: v_bounds[0] + (v_bounds[1] - v_bounds[0]) * b}\r
        for a in SIGN_FRACTIONS\r
        for b in SIGN_FRACTIONS\r
    ]\r
\r
\r
def without_absolute_values(expression, u_bounds, v_bounds):\r
    """|g| replaced by g or -g when g keeps one sign inside the rectangle, as\r
    |sin u| = sin u for 0 ≤ u ≤ π."""\r
    points = sample_points(u_bounds, v_bounds)\r
    replacements = {}\r
    for absolute in expression.atoms(sympy.Abs):\r
        inside = absolute.args[0]\r
        try:\r
            signs = {sympy.sign(sympy.N(inside.subs(point))) for point in points}\r
        except TypeError:\r
            continue\r
        if signs <= {0, 1}:\r
            replacements[absolute] = inside\r
        elif signs <= {0, -1}:\r
            replacements[absolute] = -inside\r
    return expression.xreplace(replacements)\r
\r
\r
def simplify_on_rectangle(expression, u_bounds, v_bounds):\r
    """expression simplified for points in the rectangle: a parameter that is\r
    never negative there is treated as nonnegative (so √(u²) = u), and absolute\r
    values whose inside keeps one sign are removed."""\r
    replacements = {}\r
    for symbol, (low, _) in ((U, u_bounds), (V, v_bounds)):\r
        if low.is_nonnegative:\r
            replacements[symbol] = sympy.Symbol(symbol.name, nonnegative=True)\r
    simpler = sympy.simplify(expression.xreplace(replacements))\r
    simpler = simpler.xreplace({value: key for key, value in replacements.items()})\r
    return sympy.simplify(without_absolute_values(simpler, u_bounds, v_bounds))\r
\r
\r
def normal_steps(position, u_bounds, v_bounds, need_length):\r
    """r_u, r_v, the normal r_u × r_v, and (for area and f dS) its length."""\r
    ru, rv = position.diff(U), position.diff(V)\r
    # Simplified without new angles: sin u cos u stays, not sin(2u)/2.\r
    normal = ru.cross(rv).applyfunc(gentle)\r
    steps = [\r
        make_step(\r
            "Partial derivatives of r",\r
            r"Differentiate each component of $\\mathbf{r}(u, v)$ with respect to $u$, then $v$. They are "\r
            r"tangent to the surface: $\\mathbf{r}_u$ along the curves where $v$ is fixed, $\\mathbf{r}_v$ along "\r
            r"those where $u$ is fixed.",\r
            [separate(rf"\\mathbf{{r}}_u = {vector_latex(ru)}", rf"\\mathbf{{r}}_v = {vector_latex(rv)}")],\r
        ),\r
        make_step(\r
            "Normal vector from the cross product",\r
            r"The cross product of two tangent vectors is perpendicular to the surface. Its length is the area "\r
            r"of the parallelogram they span.",\r
            [\r
                r"\\mathbf{r}_u \\times \\mathbf{r}_v",\r
                r"\\begin{vmatrix} \\mathbf{i} & \\mathbf{j} & \\mathbf{k} \\\\ "\r
                + r" & ".join(to_latex(component) for component in ru)\r
                + r" \\\\ "\r
                + r" & ".join(to_latex(component) for component in rv)\r
                + r" \\end{vmatrix}",\r
                vector_latex(normal),\r
            ],\r
        ),\r
    ]\r
    length = None\r
    if need_length:\r
        squared = sympy.simplify(sympy.expand(normal.dot(normal)))\r
        length = simplify_on_rectangle(sympy.sqrt(squared), u_bounds, v_bounds)\r
        steps.append(\r
            make_step(\r
                "Length of the normal",\r
                r"$|\\mathbf{r}_u \\times \\mathbf{r}_v|$ is how much a small $du$ by $dv$ rectangle is stretched: "\r
                r"it becomes a patch of area $dS = |\\mathbf{r}_u \\times \\mathbf{r}_v|\\,du\\,dv$ on the surface.",\r
                [r"|\\mathbf{r}_u \\times \\mathbf{r}_v|", rf"\\sqrt{{{to_latex(squared)}}}", to_latex(length)],\r
            )\r
        )\r
    return normal, length, steps\r
\r
\r
def integrand_step(kind, position, integrand, normal, length, u_bounds, v_bounds):\r
    """The integrand in u and v, and the step that builds it."""\r
    if kind == "area":\r
        return length, None\r
    if kind == "scalar":\r
        value = on_surface(integrand, position)\r
        product = simplify_on_rectangle(value * length, u_bounds, v_bounds)\r
        step = make_step(\r
            "Function on the surface",\r
            r"Put $x(u, v)$, $y(u, v)$, $z(u, v)$ into $f$, and multiply by $|\\mathbf{r}_u \\times \\mathbf{r}_v|$: "\r
            r"$f\\,dS = f(\\mathbf{r}(u, v))\\,|\\mathbf{r}_u \\times \\mathbf{r}_v|\\,du\\,dv$.",\r
            [\r
                r"f(\\mathbf{r}(u, v))\\,|\\mathbf{r}_u \\times \\mathbf{r}_v|",\r
                rf"\\left({to_latex(value)}\\right) \\cdot {parenthesized(length)}",\r
                to_latex(product),\r
            ],\r
        )\r
        return product, step\r
    field = on_surface(integrand, position)\r
    product = sympy.expand(field.dot(normal))\r
    if not has_nonlinear_functions(product):\r
        product = simplify_on_rectangle(product, u_bounds, v_bounds)\r
    step = make_step(\r
        "Field on the surface",\r
        r"Put $x(u, v)$, $y(u, v)$, $z(u, v)$ into $\\mathbf{F}$ and dot it with the normal: "\r
        r"$\\mathbf{F} \\cdot d\\mathbf{S} = \\mathbf{F}(\\mathbf{r}(u, v)) \\cdot (\\mathbf{r}_u \\times \\mathbf{r}_v)\\,du\\,dv$, "\r
        r"the part of $\\mathbf{F}$ that goes through the surface, times the patch's area.",\r
        [\r
            r"\\mathbf{F}(\\mathbf{r}(u, v)) \\cdot (\\mathbf{r}_u \\times \\mathbf{r}_v)",\r
            rf"{vector_latex(field)} \\cdot {vector_latex(normal)}",\r
            to_latex(product),\r
        ],\r
    )\r
    return product, step\r
\r
\r
def parenthesized(value):\r
    text = to_latex(value)\r
    return rf"\\left({text}\\right)" if value.is_Add else text\r
\r
\r
def has_nonlinear_functions(expression):\r
    """Whether e^(...), sin(...), or another function is applied to something\r
    that isn't linear in u and v, like e^(v u²) or sin(uv). Such integrands\r
    almost never have an iterated antiderivative, and simplifying and trying\r
    the rules on Stewart's e^(xz²) took 19 seconds before giving up; they\r
    are integrated numerically instead."""\r
    for node in sympy.preorder_traversal(expression):\r
        if isinstance(node, sympy.Function) and node.has(U, V):\r
            argument = node.args[0]\r
            if not (argument.is_polynomial(U, V) and sympy.Poly(argument, U, V).total_degree() <= 1):\r
                return True\r
    return False\r
\r
\r
def numerical_integral(as_numeric, u_bounds, v_bounds, method):\r
    with mpmath.workdps(CHECK_DIGITS):\r
        bounds = [[mpmath.mpf(str(sympy.N(bound, CHECK_DIGITS))) for bound in side] for side in (u_bounds, v_bounds)]\r
        try:\r
            value, error = mpmath.quad(as_numeric, *bounds, method=method, error=True)\r
        except Exception:  # Numerical integration fails in many ways; all mean "no value".\r
            return None, None\r
        if isinstance(value, mpmath.mpc):\r
            if abs(value.imag) > CHECK_TOLERANCE * max(1, abs(value.real)):\r
                return None, None\r
            value = value.real\r
        return value, error\r
\r
\r
def independent_value(kind, position, integrand, u_bounds, v_bounds, method=None):\r
    """The integral computed numerically from the typed surface and f or F,\r
    with r_u × r_v left unsimplified."""\r
    ru, rv = position.diff(U), position.diff(V)\r
    normal = ru.cross(rv)\r
    if kind == "flux":\r
        expression = on_surface(integrand, position).dot(normal)\r
    else:\r
        length = sympy.sqrt(normal.dot(normal))\r
        expression = length if kind == "area" else on_surface(integrand, position) * length\r
    as_numeric = sympy.lambdify((U, V), expression, modules="mpmath")\r
    if method is not None:\r
        return numerical_integral(as_numeric, u_bounds, v_bounds, method)[0]\r
    value, error = numerical_integral(as_numeric, u_bounds, v_bounds, "gauss-legendre")\r
    if value is None or error > FAST_METHOD_TOLERANCE * max(1, abs(value)):\r
        value, _ = numerical_integral(as_numeric, u_bounds, v_bounds, "tanh-sinh")\r
    return value\r
\r
\r
def shown(value):\r
    return mpmath.nstr(value, 10).removesuffix(".0")\r
\r
\r
def value_check(kind, position, integrand, u_bounds, v_bounds, exact):\r
    numeric = independent_value(kind, position, integrand, u_bounds, v_bounds)\r
    if numeric is None:\r
        return {"status": "unchecked", "detail": "The answer couldn't be checked numerically."}, None\r
    if exact is None:\r
        other = independent_value(kind, position, integrand, u_bounds, v_bounds, "tanh-sinh")\r
        if other is not None and abs(other - numeric) <= CHECK_TOLERANCE * max(1, abs(numeric)):\r
            return {\r
                "status": "numerical",\r
                "detail": f"There is no exact form, so it was computed numerically: two different methods "\r
                f"(Gauss–Legendre and tanh-sinh quadrature) agree on \${shown(numeric)}$.",\r
            }, numeric\r
        return {\r
            "status": "unchecked",\r
            "detail": "There is no exact form, and two numerical methods didn't agree closely enough.",\r
        }, numeric\r
    with mpmath.workdps(CHECK_DIGITS):\r
        expected = mpmath.mpf(str(sympy.N(exact, CHECK_DIGITS)))\r
        if abs(numeric - expected) <= CHECK_TOLERANCE * max(1, abs(expected)):\r
            return {\r
                "status": "verified",\r
                "detail": f"Integrating numerically over the surface, straight from what you typed, gives "\r
                f"\${shown(numeric)}$, matching the exact answer.",\r
            }, numeric\r
    return {\r
        "status": "failed",\r
        "detail": f"Integrating numerically over the surface gives \${shown(numeric)}$, which doesn't match. "\r
        "Treat this answer with caution.",\r
    }, numeric\r
\r
\r
SYMBOLS = {\r
    "area": r"A = \\iint_S dS",\r
    "scalar": r"\\iint_S f\\, dS",\r
    "flux": r"\\iint_S \\mathbf{F} \\cdot d\\mathbf{S}",\r
}\r
\r
\r
def solve_surface(kind, position, u_bounds, v_bounds, integrand, general=True):\r
    """The steps and the exact value (None when it could only be computed\r
    numerically). Practice problems use it too; general=False tries only the\r
    textbook rules, for callers that would rather fall back to a number than\r
    wait on SymPy's slower general algorithms."""\r
    normal, length, steps = normal_steps(position, u_bounds, v_bounds, kind != "flux")\r
    product, step = integrand_step(kind, position, integrand, normal, length, u_bounds, v_bounds)\r
    if step is not None:\r
        steps.append(step)\r
    report("Integrating over the parameter rectangle…")\r
    iterated, iterated_steps, value = None, [], None\r
    if not has_nonlinear_functions(product):\r
        try:\r
            iterated, iterated_steps, value = iterated_integral(product, U, V, u_bounds, v_bounds, general)\r
        except InputError:\r
            pass\r
    if value is not None:\r
        value = sympy.simplify(value)\r
        steps.append(\r
            make_step(\r
                "Integrate over the parameter rectangle",\r
                rf"$u$ runs from \${to_latex(u_bounds[0])}$ to \${to_latex(u_bounds[1])}$ and $v$ from "\r
                rf"\${to_latex(v_bounds[0])}$ to \${to_latex(v_bounds[1])}$, so the surface integral is an "\r
                r"ordinary double integral: $u$ inside, then $v$.",\r
                [SYMBOLS[kind], iterated, latex_value(value)],\r
                iterated_steps[1:],\r
            )\r
        )\r
    else:\r
        steps.append(\r
            make_step(\r
                "Numerical integration",\r
                "No antiderivative was found with the textbook rules, so the double integral was computed "\r
                "numerically.",\r
                [],\r
            )\r
        )\r
    return {"steps": steps, "value": value, "normal": normal}\r
\r
\r
def surface_grid(position, u_bounds, v_bounds, count):\r
    functions = [sympy.lambdify((U, V), component, modules="math") for component in position]\r
    (a, b), (c, d) = ([float(sympy.N(bound)) for bound in side] for side in (u_bounds, v_bounds))\r
    us = [a + (b - a) * i / (count - 1) for i in range(count)]\r
    vs = [c + (d - c) * j / (count - 1) for j in range(count)]\r
    return {\r
        name: [[round(float(function(u, v)), 6) for u in us] for v in vs]\r
        for name, function in zip(("x", "y", "z"), functions)\r
    }\r
\r
\r
def normal_arrows(normal, position, u_bounds, v_bounds):\r
    """Unit normals at a few points, for showing a flux's orientation:\r
    [x, y, z, n_x, n_y, n_z]."""\r
    point_at = [sympy.lambdify((U, V), component, modules="math") for component in position]\r
    normal_at = [sympy.lambdify((U, V), component, modules="math") for component in normal]\r
    (a, b), (c, d) = ([float(sympy.N(bound)) for bound in side] for side in (u_bounds, v_bounds))\r
    arrows = []\r
    for i in range(NORMAL_GRID):\r
        for j in range(NORMAL_GRID):\r
            u = a + (b - a) * (i + 0.5) / NORMAL_GRID\r
            v = c + (d - c) * (j + 0.5) / NORMAL_GRID\r
            n = [float(f(u, v)) for f in normal_at]\r
            size = sum(component**2 for component in n) ** 0.5\r
            if size > 1e-9:\r
                arrows.append([round(float(f(u, v)), 6) for f in point_at] + [round(c / size, 6) for c in n])\r
    return arrows\r
\r
\r
def surface_integral(request):\r
    kind, position, u_bounds, v_bounds, integrand = parse_surface(request)\r
    solved = solve_surface(kind, position, u_bounds, v_bounds, integrand)\r
    report("Checking the answer numerically…")\r
    check, numeric = value_check(kind, position, integrand, u_bounds, v_bounds, solved["value"])\r
    value = solved["value"]\r
    if value is not None:\r
        answer = rf"{SYMBOLS[kind]} = {latex_value(value)}"\r
    elif numeric is not None:\r
        answer = rf"{SYMBOLS[kind]} \\approx {mpmath.nstr(numeric, 10)}"\r
    else:\r
        raise InputError("The integral couldn't be computed, even numerically.")\r
    labels = {"area": "Surface area", "scalar": "Surface integral", "flux": "Flux"}\r
    surface = (\r
        rf"\\mathbf{{r}}(u, v) = {vector_latex(position)}, \\quad {to_latex(u_bounds[0])} \\le u \\le "\r
        rf"{to_latex(u_bounds[1])}, \\quad {to_latex(v_bounds[0])} \\le v \\le {to_latex(v_bounds[1])}"\r
    )\r
    given = {\r
        "area": "",\r
        "scalar": rf"f = {to_latex(integrand)} \\quad" if kind == "scalar" else "",\r
        "flux": rf"\\mathbf{{F}} = {vector_latex(integrand)} \\quad" if kind == "flux" else "",\r
    }[kind]\r
    return {\r
        "ok": True,\r
        "operation": "surface",\r
        "kind": kind,\r
        "problemLatex": f"{given}{surface}",\r
        "results": [{"label": labels[kind], "latex": answer}],\r
        "checks": [{"label": labels[kind], "check": check}],\r
        "steps": solved["steps"],\r
        "graph": {\r
            "surface": surface_grid(position, u_bounds, v_bounds, GRID),\r
            "normals": normal_arrows(solved["normal"], position, u_bounds, v_bounds) if kind == "flux" else None,\r
        },\r
    }\r
\r
\r
# ------------------------------------------------------------------ the lesson picture\r
\r
\r
def surface_picture(request):\r
    """The lesson picture: the surface, and at each slider position (u, v) the\r
    point, r_u, r_v, the normal r_u × r_v, and its length."""\r
    _, position, u_bounds, v_bounds, _ = parse_surface({**request, "surfaceKind": "area"})\r
    ru, rv = position.diff(U), position.diff(V)\r
    normal = ru.cross(rv)\r
    functions = [sympy.lambdify((U, V), list(vector), modules="math") for vector in (position, ru, rv, normal)]\r
    (a, b), (c, d) = ([float(sympy.N(bound)) for bound in side] for side in (u_bounds, v_bounds))\r
    us = [round(a + (b - a) * i / PICTURE_STEPS, 6) for i in range(PICTURE_STEPS + 1)]\r
    vs = [round(c + (d - c) * j / PICTURE_STEPS, 6) for j in range(PICTURE_STEPS + 1)]\r
\r
    def at(u, v):\r
        point, along_u, along_v, n = ([float(component) for component in f(u, v)] for f in functions)\r
        return {\r
            "point": [round(component, 6) for component in point],\r
            "ru": [round(component, 6) for component in along_u],\r
            "rv": [round(component, 6) for component in along_v],\r
            "normal": [round(component, 6) for component in n],\r
            "stretch": round(sum(component**2 for component in n) ** 0.5, 6),\r
        }\r
\r
    try:\r
        positions = [[at(u, v) for u in us] for v in vs]\r
    except (ValueError, ZeroDivisionError, OverflowError, TypeError) as error:\r
        raise InputError("The picture couldn't be drawn: the surface isn't defined everywhere.") from error\r
    return {\r
        "ok": True,\r
        "operation": "surfacePicture",\r
        "surface": surface_grid(position, u_bounds, v_bounds, GRID),\r
        "us": us,\r
        "vs": vs,\r
        "positions": positions,\r
        "steps": [round((b - a) / PICTURE_STEPS, 6), round((d - c) / PICTURE_STEPS, 6)],\r
    }\r
`,"./python/mathlab/tangent.py":`"""Tangent planes and linear approximation.\r
\r
For a graph z = f(x, y), the tangent plane at (a, b) is\r
z = f(a, b) + f_x(a, b)(x - a) + f_y(a, b)(y - b); as a function, it is the\r
linearization L(x, y), which approximates f near (a, b). For a level surface\r
F(x, y, z) = k, the gradient ∇F at a point is perpendicular to the surface,\r
so the tangent plane is ∇F(P) · ⟨x - a, y - b, z - c⟩ = 0.\r
"""\r
\r
from decimal import Decimal\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.checks import numeric_function\r
from mathlab.directional import gradient_steps, latex_value, number, numerical_rate\r
from mathlab.expressions import X, Y, Z, InputError, factor_latex, to_latex\r
from mathlab.multivariable import sample_square, sample_surface\r
from mathlab.parsing import constants_in\r
from mathlab.progress import report\r
from mathlab.steps import make_step, separate\r
from mathlab.vectors import vector_latex\r
\r
CHECK_DIGITS = 30\r
CHECK_TOLERANCE = mpmath.mpf("1e-12")\r
# The lesson picture: a fixed square, and the points the slider can reach.\r
PICTURE_HALF_WIDTH = 1.5\r
PICTURE_STEP = sympy.Rational(1, 4)\r
\r
\r
def terminating_decimal(value):\r
    """A fraction whose decimal ends, like 41/20 = 2.05, written as that exact\r
    decimal (as it was typed); None for anything else, like 1/3."""\r
    if not (isinstance(value, sympy.Rational) and not value.is_Integer):\r
        return None\r
    denominator = value.q\r
    for factor in (2, 5):\r
        while denominator % factor == 0:\r
            denominator //= factor\r
    if denominator != 1:\r
        return None\r
    # Exact: the denominator is a product of 2s and 5s, so it divides a power of 10.\r
    return str(Decimal(value.p) / Decimal(value.q))\r
\r
\r
def show(value):\r
    """A value in LaTeX: a terminating decimal as a decimal, otherwise exact with\r
    a decimal approximation."""\r
    return terminating_decimal(value) or latex_value(value)\r
\r
\r
def as_factor(value):\r
    """show(value), in parentheses when it is negative, for a product."""\r
    text = show(value)\r
    return rf"\\left({text}\\right)" if value.could_extract_minus_sign() else text\r
\r
\r
def point_latex(point):\r
    return rf"\\left({', '.join(terminating_decimal(value) or to_latex(value) for value in point)}\\right)"\r
\r
\r
def parse_point(texts, names):\r
    texts = [text if isinstance(text, str) else "" for text in (texts or [])]\r
    texts += [""] * (len(names) - len(texts))\r
    return tuple(number(text, f"point's {name}") for text, name in zip(texts, names))\r
\r
\r
def only_variables(function, variables, kind):\r
    constants = constants_in(function, variables)\r
    if constants:\r
        names = ", ".join(str(variable) for variable in variables)\r
        raise InputError(\r
            f"{kind} must use only {names}, so the answers are numbers. "\r
            f"Remove {', '.join(str(constant) for constant in constants)}."\r
        )\r
\r
\r
def partials_check(function, variables, point, partials):\r
    """The partial derivatives at the point, compared with numerical differentiation."""\r
    axes = [sympy.Matrix([1 if i == j else 0 for j in range(len(variables))]) for i in range(len(variables))]\r
    with mpmath.workdps(CHECK_DIGITS):\r
        worst = mpmath.mpf(0)\r
        for axis, exact in zip(axes, partials):\r
            numeric = numerical_rate(function, variables, point, axis)\r
            if numeric is None or isinstance(numeric, mpmath.mpc):\r
                return {"status": "unchecked", "detail": "The slopes couldn't be checked numerically."}\r
            expected = mpmath.mpf(str(sympy.N(exact, CHECK_DIGITS)))\r
            worst = max(worst, abs(numeric - expected) / max(1, abs(expected)))\r
        if worst <= CHECK_TOLERANCE:\r
            return {\r
                "status": "verified",\r
                "detail": "Numerical differentiation at the point gives the same partial derivatives, "\r
                "so the plane has the surface's slopes there.",\r
            }\r
    return {\r
        "status": "failed",\r
        "detail": "Numerical differentiation at the point gives different partial derivatives. "\r
        "Treat this answer with caution.",\r
    }\r
\r
\r
def value_check(function, point, exact):\r
    """f at a point, evaluated straight from the typed expression to 30 digits,\r
    compared with SymPy's exact value."""\r
    as_numeric = numeric_function(function, (X, Y))\r
    with mpmath.workdps(CHECK_DIGITS):\r
        try:\r
            numeric = as_numeric(*(mpmath.mpf(str(sympy.N(value, CHECK_DIGITS))) for value in point))\r
        except Exception:  # Evaluation fails in many ways; all mean "unchecked".\r
            numeric = None\r
        if numeric is None or isinstance(numeric, mpmath.mpc):\r
            return {"status": "unchecked", "detail": "The exact value couldn't be checked numerically."}\r
        expected = mpmath.mpf(str(sympy.N(exact, CHECK_DIGITS)))\r
        shown = mpmath.nstr(numeric, 10)\r
        if abs(numeric - expected) <= CHECK_TOLERANCE * max(1, abs(expected)):\r
            return {\r
                "status": "verified",\r
                "detail": f"Evaluating f directly to 30 digits gives \${shown}$, matching the exact value.",\r
            }\r
    return {\r
        "status": "failed",\r
        "detail": f"Evaluating f directly gives \${shown}$, which doesn't match. Treat this answer with caution.",\r
    }\r
\r
\r
def plane_patch(surface, value, slopes, point):\r
    """The tangent plane over the middle half of the surface's square, for drawing."""\r
    xs, ys = surface["x"], surface["y"]\r
    a, b = (float(sympy.N(coordinate)) for coordinate in point)\r
    z0 = float(sympy.N(value))\r
    fx, fy = (float(sympy.N(slope)) for slope in slopes)\r
    quarter = len(xs) // 4\r
    px, py = xs[quarter:-quarter], ys[quarter:-quarter]\r
    return {\r
        "x": px,\r
        "y": py,\r
        "z": [[round(z0 + fx * (x - a) + fy * (y - b), 6) for x in px] for y in py],\r
    }\r
\r
\r
def solve_graph(function, point, near=None):\r
    """The tangent plane to z = f(x, y) at the point, the linearization, and if\r
    near is given, the approximation there. Returns the steps and the values."""\r
    a, b = point\r
    at = point_latex(point)\r
    value = sympy.simplify(function.subs({X: a, Y: b}))\r
    if not value.is_finite:\r
        raise InputError(f"f isn't defined at \${at}$. Choose another point.")\r
    gradient_step, gradient = gradient_steps(function, (X, Y))\r
    fx, fy = (sympy.simplify(partial.subs({X: a, Y: b})) for partial in gradient)\r
    if not (fx.is_finite and fy.is_finite):\r
        raise InputError(f"A partial derivative of f isn't defined at \${at}$, so there is no tangent plane there.")\r
    plane = sympy.expand(value + fx * (X - a) + fy * (Y - b))\r
    steps = [\r
        gradient_step,\r
        make_step(\r
            "Value and slopes at the point",\r
            rf"Put \${at}$ into $f$, $f_x$, and $f_y$: the height of the surface there and its slopes "\r
            r"in the $x$ and $y$ directions.",\r
            [\r
                rf"f{at} = {to_latex(value)}, \\quad f_x{at} = {to_latex(fx)}, \\quad f_y{at} = {to_latex(fy)}",\r
            ],\r
        ),\r
        make_step(\r
            "Tangent plane",\r
            r"The tangent plane passes through the point on the surface and has the same slopes "\r
            r"there: $z - z_0 = f_x(a, b)(x - a) + f_y(a, b)(y - b)$.",\r
            # One part: two different equations, joined by an arrow, not by =.\r
            [\r
                rf"z - {factor_latex(value)} = {factor_latex(fx)}\\left({to_latex(X - a)}\\right) + "\r
                rf"{factor_latex(fy)}\\left({to_latex(Y - b)}\\right) \\quad\\Longrightarrow\\quad "\r
                rf"z = {to_latex(plane)}"\r
            ],\r
        ),\r
        make_step(\r
            "Linearization",\r
            r"The tangent plane, read as a function, is the linearization $L(x, y)$. Near the "\r
            r"point the surface and the plane are close, so $f(x, y) \\approx L(x, y)$ there.",\r
            [rf"L(x, y) = {to_latex(plane)}"],\r
        ),\r
    ]\r
    solved = {"steps": steps, "value": value, "slopes": (fx, fy), "plane": plane}\r
    if near is not None:\r
        x1, y1 = near\r
        approximate = sympy.simplify(plane.subs({X: x1, Y: y1}))\r
        actual = sympy.simplify(function.subs({X: x1, Y: y1}))\r
        if not actual.is_finite:\r
            raise InputError(f"f isn't defined at \${point_latex(near)}$, so there is nothing to approximate.")\r
        dx, dy = x1 - a, y1 - b\r
        differential = sympy.simplify(fx * dx + fy * dy)\r
        change = sympy.simplify(actual - value)\r
        steps.append(\r
            make_step(\r
                "Linear approximation",\r
                rf"Use $L$ in place of $f$ at the nearby point \${point_latex(near)}$, and compare "\r
                r"with the exact value.",\r
                [\r
                    separate(\r
                        rf"f{point_latex(near)} \\approx L{point_latex(near)} = {show(approximate)}",\r
                        rf"f{point_latex(near)} = {show(actual)}",\r
                    )\r
                ],\r
            )\r
        )\r
        steps.append(\r
            make_step(\r
                "Differential",\r
                r"The differential $dz = f_x\\,dx + f_y\\,dy$ estimates the change in $z$ along the "\r
                r"tangent plane; $\\Delta z$ is the actual change along the surface.",\r
                [\r
                    separate(\r
                        rf"dx = {show(dx)}, \\quad dy = {show(dy)}",\r
                        rf"dz = {factor_latex(fx)} \\cdot {as_factor(dx)} + {factor_latex(fy)} \\cdot "\r
                        rf"{as_factor(dy)} = {show(differential)}",\r
                        rf"\\Delta z = f{point_latex(near)} - f{at} = {show(change)}",\r
                    )\r
                ],\r
            )\r
        )\r
        solved.update(approximate=approximate, actual=actual, differential=differential, change=change)\r
    return solved\r
\r
\r
def tangent_to_graph(function, point_texts, near_texts):\r
    if function.has(Z):\r
        raise InputError(\r
            "A graph z = f(x, y) uses only x and y. For an equation with z, choose a level surface."\r
        )\r
    only_variables(function, (X, Y), "f")\r
    point = parse_point(point_texts, ("x", "y"))\r
    near = None\r
    if near_texts and any(isinstance(text, str) and text.strip() for text in near_texts):\r
        near = parse_point(near_texts, ("x", "y"))\r
    report("Finding the tangent plane…")\r
    solved = solve_graph(function, point, near)\r
    at = point_latex(point)\r
    results = [\r
        {"label": "Tangent plane", "latex": rf"z = {to_latex(solved['plane'])}"},\r
        {"label": "Linearization", "latex": rf"L(x, y) = {to_latex(solved['plane'])}"},\r
    ]\r
    checks = [{"label": "Tangent plane", "check": partials_check(function, (X, Y), point, solved["slopes"])}]\r
    if near is not None:\r
        there = point_latex(near)\r
        results += [\r
            {"label": "Approximation", "latex": rf"f{there} \\approx L{there} = {show(solved['approximate'])}"},\r
            {"label": "Exact value", "latex": rf"f{there} = {show(solved['actual'])}"},\r
            {\r
                "label": "dz and Δz",\r
                "latex": rf"dz = {show(solved['differential'])}, \\quad \\Delta z = {show(solved['change'])}",\r
            },\r
        ]\r
        checks.append({"label": "Exact value", "check": value_check(function, near, solved["actual"])})\r
    surface = sample_surface(function, point)\r
    return {\r
        "ok": True,\r
        "operation": "tangent",\r
        "kind": "graph",\r
        "functionLatex": rf"z = f(x, y) = {to_latex(function)}, \\text{{ at }} {at}",\r
        "results": results,\r
        "checks": checks,\r
        "steps": solved["steps"],\r
        "graph": {"surface": surface, "plane": plane_patch(surface, solved["value"], solved["slopes"], point)},\r
    }\r
\r
\r
def standard_plane(expression):\r
    """a x + b y + c z + d = 0 with whole-number coefficients and no common\r
    factor, the first one positive, when the coefficients are rational."""\r
    numerator, _ = sympy.fraction(sympy.together(sympy.expand(expression)))\r
    numerator = sympy.expand(numerator)\r
    try:\r
        polynomial = sympy.Poly(numerator, X, Y, Z)\r
    except sympy.PolynomialError:\r
        return numerator\r
    if all(coefficient.is_Rational for coefficient in polynomial.coeffs()):\r
        _, polynomial = polynomial.primitive()\r
        numerator = polynomial.as_expr()\r
    leading = next((numerator.coeff(variable) for variable in (X, Y, Z) if numerator.coeff(variable) != 0), 1)\r
    return sympy.expand(-numerator) if leading.could_extract_minus_sign() else numerator\r
\r
\r
def tangent_to_level_surface(function, point_texts):\r
    only_variables(function, (X, Y, Z), "F")\r
    point = parse_point(point_texts, ("x", "y", "z"))\r
    a, b, c = point\r
    at = point_latex(point)\r
    substitutions = {X: a, Y: b, Z: c}\r
    level = sympy.simplify(function.subs(substitutions))\r
    if not level.is_finite:\r
        raise InputError(f"F isn't defined at \${at}$. Choose another point.")\r
    report("Finding the gradient…")\r
    gradient_step, gradient = gradient_steps(function, (X, Y, Z))\r
    normal = gradient.subs(substitutions).applyfunc(sympy.simplify)\r
    if not all(component.is_finite for component in normal):\r
        raise InputError(f"A partial derivative of F isn't defined at \${at}$, so there is no tangent plane there.")\r
    if all(component == 0 for component in normal):\r
        raise InputError(\r
            f"$\\\\nabla F{at} = \\\\mathbf{{0}}$, so it gives no normal direction, and the surface "\r
            "may not have a tangent plane there."\r
        )\r
    offset = sympy.Matrix([X - a, Y - b, Z - c])\r
    plane = standard_plane(normal.dot(offset))\r
    t = sympy.Symbol("t", real=True)\r
    line = [sympy.expand(coordinate + component * t) for coordinate, component in zip(point, normal)]\r
    steps = [\r
        make_step(\r
            "The level surface through the point",\r
            rf"$F{at} = {to_latex(level)}$, so the point lies on the level surface "\r
            rf"$F(x, y, z) = {to_latex(level)}$.",\r
            [rf"{to_latex(function)} = {to_latex(level)}"],\r
        ),\r
        gradient_step,\r
        make_step(\r
            "Normal vector",\r
            r"The gradient is perpendicular to the level surface through the point, so "\r
            rf"$\\nabla F{at}$ is a normal vector for the tangent plane.",\r
            [rf"\\nabla F{at} = {vector_latex(normal)}"],\r
        ),\r
        make_step(\r
            "Tangent plane to a level surface",\r
            r"The tangent plane is every point $(x, y, z)$ whose offset from the point is "\r
            r"perpendicular to the normal: $\\nabla F \\cdot \\langle x - a, y - b, z - c \\rangle = 0$. "\r
            r"Expand it and clear fractions.",\r
            [\r
                rf"{vector_latex(normal)} \\cdot {vector_latex(offset)} = 0 \\quad\\Longrightarrow\\quad "\r
                rf"{to_latex(plane)} = 0"\r
            ],\r
        ),\r
        make_step(\r
            "Normal line",\r
            r"The normal line goes through the point in the direction of $\\nabla F$.",\r
            [rf"x = {to_latex(line[0])}, \\quad y = {to_latex(line[1])}, \\quad z = {to_latex(line[2])}"],\r
        ),\r
    ]\r
    return {\r
        "ok": True,\r
        "operation": "tangent",\r
        "kind": "level",\r
        "functionLatex": rf"F(x, y, z) = {to_latex(function)} = {to_latex(level)}, \\text{{ at }} {at}",\r
        "results": [\r
            {"label": "Tangent plane", "latex": rf"{to_latex(plane)} = 0"},\r
            {"label": "Normal vector", "latex": rf"\\nabla F{at} = {vector_latex(normal)}"},\r
            {\r
                "label": "Normal line",\r
                "latex": rf"x = {to_latex(line[0])}, \\quad y = {to_latex(line[1])}, \\quad z = {to_latex(line[2])}",\r
            },\r
        ],\r
        "checks": [{"label": "Normal vector", "check": partials_check(function, (X, Y, Z), point, list(normal))}],\r
        "steps": steps,\r
        # An implicit surface isn't drawn.\r
        "graph": None,\r
    }\r
\r
\r
def tangent_plane(function, kind, point_texts, near_texts=None):\r
    if kind == "level":\r
        return tangent_to_level_surface(function, point_texts)\r
    if kind == "graph":\r
        return tangent_to_graph(function, point_texts, near_texts)\r
    raise InputError("Choose a graph z = f(x, y) or a level surface F(x, y, z) = k.")\r
\r
\r
def tangent_picture(function):\r
    """The lesson picture: the surface over a fixed square around the origin,\r
    and f, f_x, f_y at every point the sliders can reach."""\r
    only_variables(function, (X, Y), "f")\r
    partials = [sympy.diff(function, variable) for variable in (X, Y)]\r
    as_numeric = [numeric_function(expression, (X, Y)) for expression in (function, *partials)]\r
    xs, ys, z = sample_square(as_numeric[0], (0, 0), PICTURE_HALF_WIDTH)\r
    steps = int(2 * PICTURE_HALF_WIDTH / PICTURE_STEP)\r
    values = [float(-PICTURE_HALF_WIDTH + index * PICTURE_STEP) for index in range(steps + 1)]\r
    points = []\r
    for b in values:\r
        row = []\r
        for a in values:\r
            with mpmath.workdps(15):\r
                try:\r
                    numbers = [float(f(mpmath.mpf(a), mpmath.mpf(b))) for f in as_numeric]\r
                except Exception:  # Undefined points raise many error types; all mean "no value".\r
                    numbers = None\r
            row.append(None if numbers is None else [round(number, 6) for number in numbers])\r
        points.append(row)\r
    return {\r
        "ok": True,\r
        "operation": "tangentPicture",\r
        "surface": {"x": xs, "y": ys, "z": z, "point": [0, 0, None]},\r
        "values": values,\r
        # points[j][i] is [f, f_x, f_y] at (values[i], values[j]), or null.\r
        "points": points,\r
    }\r
`,"./python/mathlab/trig_substitution.py":`"""Trigonometric substitution as it is taught: x = a sin θ for √(a² − x²),\r
x = a tan θ for √(a² + x²), and x = a sec θ for √(x² − a²).\r
\r
SymPy's manualintegrate has this rule but rarely shows it: shortcut rules for\r
square roots of quadratics answer first, and its rule gives up or goes wrong\r
in three ways repaired here. Its range for x = a sec θ is −a < x < a, exactly\r
where √(x² − a²) isn't defined; after substituting it leaves 1/sin² θ, which\r
it doesn't recognize as csc² θ; and it has no textbook rule for ∫ sec³ θ dθ,\r
which √(a² + x²) leads to.\r
"""\r
\r
import dataclasses\r
\r
import sympy\r
from sympy.integrals import manualintegrate as mi\r
\r
\r
@dataclasses.dataclass\r
class SecCubedRule(mi.AtomicRule):\r
    """∫ sec³ θ dθ = (sec θ tan θ + ln|sec θ + tan θ|)/2, by parts with\r
    u = sec θ and dv = sec² θ dθ: the integral comes back, and is solved for."""\r
\r
    def eval(self):\r
        t = self.variable\r
        return (sympy.sec(t) * sympy.tan(t) + sympy.log(sympy.sec(t) + sympy.tan(t))) / 2\r
\r
\r
def sec_cubed_rule(integrand, variable):\r
    """c · sec³ θ (or c / cos³ θ) as a rule, or None for anything else. Only\r
    the shape is compared, since simplifying a large trig integrand is slow."""\r
    constant, rest = integrand.as_independent(variable, as_Add=False)\r
    if rest not in (sympy.sec(variable) ** 3, sympy.cos(variable) ** -3):\r
        return None\r
    cubed = SecCubedRule(sympy.sec(variable) ** 3, variable)\r
    if constant == 1:\r
        return cubed\r
    return mi.ConstantTimesRule(integrand, variable, constant, sympy.sec(variable) ** 3, cubed)\r
\r
\r
@dataclasses.dataclass\r
class KnownAnswerRule(mi.AtomicRule):\r
    """A rule whose answer is already known: the integrand field holds it."""\r
\r
    def eval(self):\r
        return self.integrand\r
\r
\r
@dataclasses.dataclass\r
class TextbookTrigSubstitutionRule(mi.TrigSubstitutionRule):\r
    """SymPy's rule, but its conversion back to x knows only sin, cos, and tan,\r
    so sec, csc, and cot in the θ answer are first written with them; and\r
    arccos(a/x), which x = a sec θ gives, is written arcsec(x/a), as in\r
    textbooks."""\r
\r
    def eval(self):\r
        theta = self.theta\r
        in_sin_cos = self.substep.eval().subs(\r
            {\r
                sympy.sec(theta): 1 / sympy.cos(theta),\r
                sympy.csc(theta): 1 / sympy.sin(theta),\r
                sympy.cot(theta): sympy.cos(theta) / sympy.sin(theta),\r
            }\r
        )\r
        known = dataclasses.replace(self, substep=KnownAnswerRule(in_sin_cos, theta))\r
        result = mi.TrigSubstitutionRule.eval(known)\r
        # arccos(a/x): a number over an expression in x.\r
        return result.replace(\r
            lambda e: isinstance(e, sympy.acos)\r
            and bool(e.args[0].free_symbols)\r
            and e.args[0].as_numer_denom()[0].is_number,\r
            lambda e: sympy.asec(1 / e.args[0]),\r
        )\r
\r
\r
def theta_steps(integrand, theta):\r
    """The θ integral's rule: sec³ θ by parts, or SymPy's textbook rules."""\r
    with_csc = integrand.replace(\r
        lambda e: e.is_Pow and isinstance(e.base, sympy.sin) and e.exp.is_negative,\r
        lambda e: sympy.csc(e.base.args[0]) ** (-e.exp),\r
    )\r
    special = sec_cubed_rule(with_csc, theta)\r
    if special is not None:\r
        return special\r
    # Imported here because integral_steps imports this module.\r
    from mathlab.integral_steps import choose_alternatives, with_trig_substitutions\r
\r
    return with_trig_substitutions(choose_alternatives(mi.integral_steps(with_csc, theta)))\r
\r
\r
def derivative_matches(antiderivative, integrand, symbol, point):\r
    try:\r
        difference = sympy.diff(antiderivative, symbol) - integrand\r
        value = complex(difference.subs(symbol, point).evalf())\r
    except (TypeError, ValueError):\r
        return False\r
    return abs(value) < 1e-9\r
\r
\r
def sec_range(rule, integrand, symbol, constant):\r
    """Where the x = a sec θ answer holds: √(x² − a²) needs |x| ≥ a, and the\r
    answer, found for 0 ≤ θ < π/2, may hold on only one side. None if neither."""\r
    answer = rule.eval()\r
    right = derivative_matches(answer, integrand, symbol, 2 * constant)\r
    left = derivative_matches(answer, integrand, symbol, -2 * constant)\r
    if right and left:\r
        return True\r
    if right:\r
        return symbol > constant\r
    if left:\r
        return symbol < -constant\r
    return None\r
\r
\r
def trig_substitution(integrand, symbol):\r
    """A trigonometric substitution rule for integrand, or None."""\r
    a_wild = sympy.Wild("a", exclude=[0, symbol])\r
    b_wild = sympy.Wild("b", exclude=[0, symbol])\r
    theta = sympy.Dummy("theta")\r
    for expression in integrand.find(a_wild + b_wild * symbol**2):\r
        match = expression.match(a_wild + b_wild * symbol**2)\r
        a, b = match.get(a_wild, sympy.S.Zero), match.get(b_wild, sympy.S.Zero)\r
        if not (a.is_number and b.is_number and a.is_real and b.is_real):\r
            continue\r
        constant = sympy.sqrt(abs(a)) / sympy.sqrt(abs(b))\r
        if a > 0 and b > 0:\r
            x_func = constant * sympy.tan(theta)\r
        elif a > 0 > b:\r
            x_func = constant * sympy.sin(theta)\r
        elif b > 0 > a:\r
            x_func = constant * sympy.sec(theta)\r
        else:\r
            continue\r
        # √(trig²) is the trig function itself on the range θ is taken from.\r
        powers = {}\r
        for function in (sympy.sin, sympy.cos, sympy.tan, sympy.sec, sympy.csc, sympy.cot):\r
            powers[sympy.sqrt(function(theta) ** 2)] = function(theta)\r
            powers[sympy.sqrt(function(theta) ** -2)] = 1 / function(theta)\r
        replaced = mi.manual_subs(integrand.subs(symbol, x_func).trigsimp(), powers)\r
        if replaced.has(symbol):\r
            continue\r
        replaced = (replaced * mi.manual_diff(x_func, theta)).trigsimp()\r
        replaced = replaced.xreplace({1 / sympy.cos(theta): sympy.sec(theta)})\r
        substep = theta_steps(replaced, theta)\r
        if substep.contains_dont_know():\r
            continue\r
        # With x = a sin θ the integrand is real only for |x| < a, where the\r
        # answer holds; x = a tan θ covers every x.\r
        rule = TextbookTrigSubstitutionRule(integrand, symbol, theta, x_func, replaced, substep, True)\r
        if isinstance(x_func.as_coeff_Mul()[1], sympy.sec):\r
            restriction = sec_range(rule, integrand, symbol, constant)\r
            if restriction is None:\r
                continue\r
            rule = dataclasses.replace(rule, restriction=restriction)\r
        return rule\r
    return None\r
`,"./python/mathlab/triple.py":`"""Triple integrals, as iterated integrals (Fubini's theorem in three dimensions).\r
\r
The innermost integral is taken first, with the two other variables held\r
constant, and its bounds may depend on both of them. The middle integral's\r
bounds may depend on the outermost variable, and the outermost bounds are\r
numbers. Together the bounds describe a solid region E. The value is checked\r
with a numerical triple integration.\r
"""\r
\r
import mpmath\r
import sympy\r
\r
from mathlab.antiderivatives import NoAntiderivative, find_antiderivative\r
from mathlab.checks import numeric_function\r
from mathlab.definite import INFINITY, evaluate_between, parse_bound\r
from mathlab.double import antiderivative_step\r
from mathlab.expressions import PHI, RHO, THETA, R, X, Y, Z, InputError, factor_latex, to_latex\r
from mathlab.latex_input import latex_to_text\r
from mathlab.numerical import iterated_value, no_formula_step, numerical_answer_check, shown\r
from mathlab.parsing import constants_in, parse_function\r
from mathlab.progress import report\r
from mathlab.region import real_number, simplify_on_region\r
from mathlab.steps import make_step\r
\r
# The order of integration: (innermost, middle, outermost) variables.\r
ORDERS = {\r
    "dz dy dx": (Z, Y, X),\r
    "dz dx dy": (Z, X, Y),\r
    "dy dz dx": (Y, Z, X),\r
    "dy dx dz": (Y, X, Z),\r
    "dx dz dy": (X, Z, Y),\r
    "dx dy dz": (X, Y, Z),\r
}\r
LEVELS = ("innermost", "middle", "outermost")\r
CHECK_DIGITS = 15\r
CHECK_TOLERANCE = mpmath.mpf("1e-9")\r
# The fast numerical method is trusted when it estimates its own error below this.\r
FAST_METHOD_TOLERANCE = mpmath.mpf("1e-12")\r
\r
\r
# How the variables read in messages: θ, not theta.\r
SPELLINGS = {"theta": "θ", "phi": "φ", "rho": "ρ"}\r
\r
\r
def spelled(variable):\r
    return SPELLINGS.get(str(variable), str(variable))\r
\r
\r
def names(variables):\r
    return " and ".join(spelled(variable) for variable in variables)\r
\r
\r
def parse_dependent_bound(text, name, level, variable, allowed):\r
    """A bound that is a number or an expression in the allowed outer variables."""\r
    if not isinstance(text, str) or text.strip() == "":\r
        raise InputError(f"Enter the {name} bound of the {level} integral.")\r
    if INFINITY.search(text):\r
        raise InputError("Infinite bounds in a triple integral aren't supported yet.")\r
    try:\r
        bound = parse_function(latex_to_text(text), allowed)\r
    except InputError as error:\r
        raise InputError(f"The {level} integral's {name} bound: {error}") from error\r
    used = {str(symbol) for symbol in bound.free_symbols}\r
    if str(variable) in used:\r
        raise InputError(\r
            f"The {level} integral's bounds can depend on {names(allowed)} but not on "\r
            f"{spelled(variable)}, the variable it integrates."\r
        )\r
    if used - {str(symbol) for symbol in allowed}:\r
        raise InputError(\r
            f"The {level} integral's {name} bound can use only numbers and {names(allowed)}."\r
        )\r
    return bound\r
\r
\r
def parse_outermost_bound(text, name):\r
    bound = parse_bound(text, f"outermost integral's {name}")\r
    if bound.is_infinite:\r
        raise InputError("Infinite bounds in a triple integral aren't supported yet.")\r
    return bound\r
\r
\r
def parse_bounds(variables, texts):\r
    """The bounds of each integral, innermost first, as (lower, upper) pairs."""\r
    _, middle, outer = variables\r
    allowed = {"innermost": (middle, outer), "middle": (outer,)}\r
    bounds = []\r
    for level, variable, pair in zip(LEVELS[:2], variables, texts):\r
        bounds.append(\r
            tuple(\r
                parse_dependent_bound(text, name, level, variable, allowed[level])\r
                for text, name in zip(pair, ("lower", "upper"))\r
            )\r
        )\r
    outer_bounds = tuple(\r
        parse_outermost_bound(text, name) for text, name in zip(texts[2], ("lower", "upper"))\r
    )\r
    if (outer_bounds[1] - outer_bounds[0]).is_negative:\r
        raise InputError("The outermost integral's lower bound must be at most its upper bound.")\r
    bounds.append(outer_bounds)\r
    return bounds\r
\r
\r
def integrate_level(function, variable, low, high, rule, explanation, region=None):\r
    """One integral of the three: its step and its value. region holds the outer\r
    variables and their bounds, where the value is used and can be simplified."""\r
    antiderivative, _, steps, _ = find_antiderivative(function, variable)\r
    math, value = evaluate_between(function, antiderivative, low, high, variable)\r
    if region is not None:\r
        simpler = simplify_on_region(value, *region)\r
        if simpler != value:\r
            math.append(to_latex(simpler))\r
            value = simpler\r
    if value.has(sympy.nan, sympy.zoo, sympy.oo, -sympy.oo):\r
        raise InputError(\r
            "One of the integrals has no finite value everywhere on the region, so this triple "\r
            "integral is improper, which the Solver can't do yet."\r
        )\r
    step = make_step(\r
        rule, explanation, math, [antiderivative_step(function, variable, antiderivative, steps)]\r
    )\r
    return step, value\r
\r
\r
def nested_quad(as_numeric, interval_functions, outer_interval, method):\r
    """The triple integral computed numerically, and the largest error estimate of\r
    any of its one-variable integrals."""\r
    inner_interval, middle_interval = interval_functions\r
    largest_error = [mpmath.mpf(0)]\r
\r
    def quad(integrand, interval):\r
        result, error = mpmath.quad(integrand, interval, method=method, error=True)\r
        largest_error[0] = max(largest_error[0], abs(error))\r
        return result\r
\r
    total = quad(\r
        lambda o: quad(\r
            lambda m: quad(lambda i: real_number(as_numeric(i, m, o)), inner_interval(m, o)),\r
            middle_interval(o),\r
        ),\r
        outer_interval,\r
    )\r
    return total, largest_error[0]\r
\r
\r
def numerical_check(function, variables, bounds, value):\r
    inner, middle, outer = variables\r
    as_numeric = numeric_function(function, (inner, middle, outer))\r
    inner_low, inner_high = (numeric_function(bound, (middle, outer)) for bound in bounds[0])\r
    middle_low, middle_high = (numeric_function(bound, (outer,)) for bound in bounds[1])\r
    interval_functions = (\r
        lambda m, o: [real_number(inner_low(m, o)), real_number(inner_high(m, o))],\r
        lambda o: [real_number(middle_low(o)), real_number(middle_high(o))],\r
    )\r
    with mpmath.workdps(CHECK_DIGITS):\r
        outer_interval = [mpmath.mpf(str(sympy.N(bound, CHECK_DIGITS))) for bound in bounds[2]]\r
        try:\r
            exact = mpmath.mpmathify(sympy.N(value, CHECK_DIGITS))\r
            # Gauss-Legendre is very fast on smooth functions; when it isn't sure\r
            # of its answer (as at a sphere's edge), tanh-sinh is slower but\r
            # handles such edges well.\r
            numeric, error = nested_quad(as_numeric, interval_functions, outer_interval, "gauss-legendre")\r
            if error > FAST_METHOD_TOLERANCE * max(1, abs(numeric)):\r
                numeric, _ = nested_quad(as_numeric, interval_functions, outer_interval, "tanh-sinh")\r
        except Exception:  # Numerical integration fails in many ways; all mean "unchecked".\r
            numeric = None\r
        if numeric is None or isinstance(numeric, mpmath.mpc) or isinstance(exact, mpmath.mpc):\r
            return {"status": "unchecked", "detail": "The answer couldn't be checked numerically."}\r
        shown = mpmath.nstr(numeric, 10).removesuffix(".0")\r
        if abs(numeric - exact) <= CHECK_TOLERANCE * max(1, abs(exact)):\r
            return {\r
                "status": "verified",\r
                "detail": f"A numerical triple integration gives \${shown}$, matching the exact "\r
                "answer.",\r
            }\r
        return {\r
            "status": "failed",\r
            "detail": f"A numerical triple integration gives \${shown}$, which doesn't match. "\r
            "Treat this answer with caution.",\r
        }\r
\r
\r
def iterated_triple_integral(function, variables, bounds):\r
    """The iterated integral's LaTeX, its steps, and its values: the innermost\r
    integral (a function of the middle and outermost variables), the middle\r
    integral (a function of the outermost variable), and the exact value."""\r
    inner, middle, outer = variables\r
    latex = [to_latex(variable) for variable in variables]\r
    iterated = to_latex(\r
        sympy.Integral(function, *((variable, *pair) for variable, pair in zip(variables, bounds)))\r
    )\r
\r
    def interval(pair):\r
        return rf"from \${to_latex(pair[0])}$ to \${to_latex(pair[1])}$"\r
\r
    steps = [\r
        make_step(\r
            "Iterated triple integral",\r
            rf"Write the triple integral over the solid $E$ as an iterated integral: integrate "\r
            rf"with respect to \${latex[0]}$ first, {interval(bounds[0])}; then \${latex[1]}$ "\r
            rf"{interval(bounds[1])}; then \${latex[2]}$ {interval(bounds[2])}.",\r
            [rf"\\iiint_{{E}} {to_latex(function)}\\, dV", iterated],\r
        )\r
    ]\r
    report("Integrating the innermost integral…")\r
    step, inner_value = integrate_level(\r
        function,\r
        inner,\r
        *bounds[0],\r
        "Innermost integral",\r
        rf"Integrate with respect to \${latex[0]}$, treating \${latex[1]}$ and \${latex[2]}$ as "\r
        r"constants, then subtract the antiderivative's values at the bounds.",\r
        region=((middle, outer), bounds[1:]),\r
    )\r
    steps.append(step)\r
    report("Integrating the middle integral…")\r
    step, middle_value = integrate_level(\r
        inner_value,\r
        middle,\r
        *bounds[1],\r
        "Middle integral",\r
        rf"Integrate the result with respect to \${latex[1]}$, treating \${latex[2]}$ as a "\r
        r"constant, and evaluate between its bounds.",\r
        region=((outer,), bounds[2:]),\r
    )\r
    steps.append(step)\r
    report("Integrating the outermost integral…")\r
    step, value = integrate_level(\r
        middle_value,\r
        outer,\r
        *bounds[2],\r
        "Outermost integral",\r
        rf"Integrate the result with respect to \${latex[2]}$ and evaluate between its bounds.",\r
    )\r
    steps.append(step)\r
    return iterated, steps, (inner_value, middle_value, value)\r
\r
\r
# Cylindrical and spherical coordinates: the variables in the usual order\r
# (innermost first), x, y, and z in terms of them, and the volume factor:\r
# dV = r dz dr dθ, or ρ² sin φ dρ dφ dθ.\r
COORDINATE_SYSTEMS = {\r
    "cylindrical": {\r
        "name": "cylindrical",\r
        "variables": (Z, R, THETA),\r
        "xyz": (R * sympy.cos(THETA), R * sympy.sin(THETA), Z),\r
        "factor": R,\r
        "substitution": r"x = r\\cos\\theta, \\quad y = r\\sin\\theta, \\quad z = z",\r
        "volume": r"dV = r\\, dz\\, dr\\, d\\theta",\r
        "why": r"A small box in cylindrical coordinates has sides $dr$, $r\\,d\\theta$ (an arc of a "\r
        r"circle of radius $r$), and $dz$, so its volume is $r\\,dz\\,dr\\,d\\theta$.",\r
    },\r
    "spherical": {\r
        "name": "spherical",\r
        "variables": (RHO, PHI, THETA),\r
        "xyz": (\r
            RHO * sympy.sin(PHI) * sympy.cos(THETA),\r
            RHO * sympy.sin(PHI) * sympy.sin(THETA),\r
            RHO * sympy.cos(PHI),\r
        ),\r
        "factor": RHO**2 * sympy.sin(PHI),\r
        "substitution": r"x = \\rho\\sin\\phi\\cos\\theta, \\quad y = \\rho\\sin\\phi\\sin\\theta, \\quad z = \\rho\\cos\\phi",\r
        "volume": r"dV = \\rho^2 \\sin\\phi\\, d\\rho\\, d\\phi\\, d\\theta",\r
        "why": r"A small box in spherical coordinates has sides $d\\rho$, $\\rho\\,d\\phi$ (an arc of "\r
        r"a circle of radius $\\rho$), and $\\rho\\sin\\phi\\,d\\theta$ (an arc of a circle of radius "\r
        r"$\\rho\\sin\\phi$, the distance to the $z$-axis), so its volume is "\r
        r"$\\rho^2\\sin\\phi\\,d\\rho\\,d\\phi\\,d\\theta$.",\r
    },\r
}\r
\r
\r
def change_coordinates(function, system):\r
    """f(x, y, z) in the new coordinates, times the volume factor: the step and\r
    the new integrand."""\r
    x, y, z = system["xyz"]\r
    substituted = sympy.simplify(function.subs({X: x, Y: y, Z: z}, simultaneous=True))\r
    integrand = sympy.simplify(substituted * system["factor"])\r
    differentials = r"\\,".join(rf"d{to_latex(variable)}" for variable in system["variables"])\r
    rewritten = (\r
        ""\r
        if substituted == function\r
        else rf" Here $f = {to_latex(function)}$ becomes \${to_latex(substituted)}$."\r
    )\r
    step = make_step(\r
        f"Change to {system['name']} coordinates",\r
        rf"Write $x$, $y$, and $z$ in {system['name']} coordinates, \${system['substitution']}$, "\r
        rf"and replace $dV$ by \${system['volume']}$. {system['why']}{rewritten}",\r
        [\r
            r"f\\, dV",\r
            rf"{factor_latex(substituted)} \\cdot {factor_latex(system['factor'])}\\, {differentials}",\r
            rf"{to_latex(integrand)}\\, {differentials}",\r
        ],\r
    )\r
    return step, integrand\r
\r
\r
def triple_integral(function, order, bound_texts, coordinates="rectangular"):\r
    """bound_texts holds (lower, upper) LaTeX pairs, innermost integral first.\r
    In cylindrical or spherical coordinates the order is the usual one,\r
    dz dr dθ or dρ dφ dθ, and the bounds are in those coordinates."""\r
    system = COORDINATE_SYSTEMS.get(coordinates)\r
    if system is None and coordinates not in (None, "rectangular"):\r
        raise InputError("Choose rectangular, cylindrical, or spherical coordinates.")\r
    if system is None and order not in ORDERS:\r
        raise InputError("Choose the order of integration, such as dz dy dx.")\r
    variables = system["variables"] if system else ORDERS[order]\r
    constants = constants_in(function, (X, Y, Z))\r
    if constants:\r
        raise InputError(\r
            f"A triple integral needs a function of x, y, and z alone, so its answer is a "\r
            f"number. Remove {', '.join(str(constant) for constant in constants)}."\r
        )\r
    bounds = parse_bounds(variables, bound_texts)\r
    # Imported here because solid imports this module.\r
    from mathlab.solid import solid_graph\r
\r
    # Drawn from f as typed, in x, y, and z, before any change of coordinates.\r
    report("Drawing the solid…")\r
    graph = solid_graph(function, variables, bounds, system["xyz"] if system else None)\r
    first_steps = []\r
    if system:\r
        step, function = change_coordinates(function, system)\r
        first_steps.append(step)\r
    try:\r
        iterated, steps, (_, _, value) = iterated_triple_integral(function, variables, bounds)\r
    except NoAntiderivative as error:\r
        report("No formula was found, so integrating numerically…")\r
        value = iterated_value(function, variables, bounds)\r
        iterated = to_latex(\r
            sympy.Integral(function, *((variable, *pair) for variable, pair in zip(variables, bounds)))\r
        )\r
        return {\r
            "ok": True,\r
            "operation": "triple",\r
            "equationLatex": rf"{iterated} \\approx {shown(value)}",\r
            "check": numerical_answer_check(value, "the same method with twice as many points"),\r
            "steps": [*first_steps, no_formula_step(error.function, error.variable)],\r
            "stepsNote": None,\r
            "graph": graph,\r
        }\r
    steps = [*first_steps, *steps]\r
    equation = f"{iterated} = {to_latex(value)}"\r
    if not value.is_Rational:\r
        equation += rf" \\approx {mpmath.nstr(mpmath.mpf(str(sympy.N(value, 15))), 6)}"\r
    report("Checking the answer numerically…")\r
    return {\r
        "ok": True,\r
        "operation": "triple",\r
        "equationLatex": equation,\r
        "check": numerical_check(function, variables, bounds, value),\r
        "steps": steps,\r
        "stepsNote": None,\r
        "graph": graph,\r
    }\r
`,"./python/mathlab/vectors.py":`"""Vectors in 3D: length, dot product, angle, and projection, with steps."""\r
\r
import math\r
\r
import sympy\r
\r
from mathlab.expressions import InputError, factor_latex, to_latex\r
from mathlab.parsing import parse_function\r
from mathlab.steps import make_step\r
\r
\r
def parse_vector(components, name):\r
    """Three components, each a number like 2, -1/2, or sqrt(3), as exact values."""\r
    if not isinstance(components, list) or len(components) != 3:\r
        raise InputError(f"Enter three components for {name}.")\r
    values = []\r
    for text in components:\r
        if not isinstance(text, str) or not text.strip():\r
            raise InputError(f"Fill in every component of {name}.")\r
        value = parse_function(text, variables=())\r
        if value.free_symbols:\r
            raise InputError(f"The components of {name} must be numbers, like 2, -1/2, or sqrt(3).")\r
        values.append(value)\r
    return sympy.Matrix(values)\r
\r
\r
def vector_latex(vector):\r
    return rf"\\langle {', '.join(to_latex(component) for component in vector)} \\rangle"\r
\r
\r
def length(vector):\r
    return sympy.sqrt(sympy.expand(vector.dot(vector)))\r
\r
\r
def degrees(angle):\r
    return f"{math.degrees(float(angle)):.4g}"\r
\r
\r
def length_step(vector, name):\r
    squares = " + ".join(f"{factor_latex(component)}^{{2}}" for component in vector)\r
    return make_step(\r
        f"Length of {name}",\r
        rf"The length is the square root of the sum of the squared components: "\r
        rf"$|\\mathbf{{v}}| = \\sqrt{{v_1^2 + v_2^2 + v_3^2}}$.",\r
        [rf"|\\mathbf{{{name}}}|", rf"\\sqrt{{{squares}}}", to_latex(length(vector))],\r
    )\r
\r
\r
def products_latex(a, b):\r
    """a₁ · b₁ + a₂ · b₂ + a₃ · b₃, with a dot so that 4 · 2 doesn't read as 42."""\r
    return " + ".join(rf"{factor_latex(x)} \\cdot {factor_latex(y)}" for x, y in zip(a, b))\r
\r
\r
def dot_product_step(a, b):\r
    return make_step(\r
        "Dot product",\r
        r"Multiply matching components and add: "\r
        r"$\\mathbf{a} \\cdot \\mathbf{b} = a_1 b_1 + a_2 b_2 + a_3 b_3$.",\r
        [r"\\mathbf{a} \\cdot \\mathbf{b}", products_latex(a, b), to_latex(sympy.simplify(a.dot(b)))],\r
    )\r
\r
\r
def angle_result(a, b, dot):\r
    """The angle between a and b, or a note when it is undefined."""\r
    if length(a) == 0 or length(b) == 0:\r
        return None, make_step(\r
            "Angle",\r
            "A zero vector has no direction, so the angle between the vectors is undefined.",\r
            [],\r
        )\r
    cosine = sympy.radsimp(sympy.simplify(dot / (length(a) * length(b))))\r
    angle = sympy.acos(cosine)\r
    if dot == 0:\r
        note = r" Because $\\mathbf{a} \\cdot \\mathbf{b} = 0$, the vectors are perpendicular."\r
    elif abs(cosine) == 1:\r
        note = " Because the cosine is ±1, the vectors are parallel."\r
    else:\r
        note = ""\r
    step = make_step(\r
        "Angle between the vectors",\r
        r"From $\\mathbf{a} \\cdot \\mathbf{b} = |\\mathbf{a}| |\\mathbf{b}| \\cos\\theta$, "\r
        rf"$\\cos\\theta = \\frac{{\\mathbf{{a}} \\cdot \\mathbf{{b}}}}{{|\\mathbf{{a}}| |\\mathbf{{b}}|}}$.{note}",\r
        [\r
            r"\\cos\\theta",\r
            rf"\\frac{{{to_latex(dot)}}}{{{factor_latex(length(a))} \\cdot {factor_latex(length(b))}}}",\r
            to_latex(cosine),\r
        ],\r
        [\r
            make_step(\r
                "Solve for the angle",\r
                r"Take the inverse cosine; $\\theta$ is between $0$ and $\\pi$.",\r
                [r"\\theta", to_latex(angle), rf"{degrees(angle)}^\\circ"],\r
            )\r
        ],\r
    )\r
    return angle, step\r
\r
\r
def projection_results(a, b, dot):\r
    """The scalar and vector projections of a onto b, or None if b is zero."""\r
    length_b = length(b)\r
    if length_b == 0:\r
        return None\r
    scalar = sympy.radsimp(dot / length_b)\r
    vector = (dot / length_b**2) * b\r
    step = make_step(\r
        "Projection of a onto b",\r
        r"The part of $\\mathbf{a}$ that points along $\\mathbf{b}$. The scalar projection is "\r
        r"$\\operatorname{comp}_{\\mathbf{b}} \\mathbf{a} = \\frac{\\mathbf{a} \\cdot \\mathbf{b}}{|\\mathbf{b}|}$, "\r
        r"and the vector projection is "\r
        r"$\\operatorname{proj}_{\\mathbf{b}} \\mathbf{a} = \\frac{\\mathbf{a} \\cdot \\mathbf{b}}{|\\mathbf{b}|^2} \\mathbf{b}$.",\r
        [\r
            r"\\operatorname{proj}_{\\mathbf{b}} \\mathbf{a}",\r
            rf"\\frac{{{to_latex(dot)}}}{{{factor_latex(length_b)}^{{2}}}} {vector_latex(b)}",\r
            vector_latex(vector),\r
        ],\r
    )\r
    return scalar, vector, step\r
\r
\r
def cross_product_step(a, b, names=("a", "b")):\r
    """a × b from the determinant, one component at a time. The names are how\r
    the step writes the vectors, like ("b", "c") for b × c."""\r
    cross = a.cross(b)\r
    components = [(1, 2), (2, 0), (0, 1)]\r
    written = ", ".join(\r
        rf"{factor_latex(a[i])} \\cdot {factor_latex(b[j])} - {factor_latex(a[j])} \\cdot {factor_latex(b[i])}"\r
        for i, j in components\r
    )\r
    step = make_step(\r
        "Cross product",\r
        r"Expand the determinant along its first row: each component of $\\mathbf{a} \\times \\mathbf{b}$ "\r
        r"crosses out its own column and takes the 2 by 2 determinant of what is left, with the middle "\r
        r"one's sign flipped: $\\langle a_2 b_3 - a_3 b_2,\\ a_3 b_1 - a_1 b_3,\\ a_1 b_2 - a_2 b_1 \\rangle$.",\r
        [\r
            rf"\\mathbf{{{names[0]}}} \\times \\mathbf{{{names[1]}}}",\r
            r"\\begin{vmatrix} \\mathbf{i} & \\mathbf{j} & \\mathbf{k} \\\\ "\r
            + " & ".join(to_latex(component) for component in a)\r
            + r" \\\\ "\r
            + " & ".join(to_latex(component) for component in b)\r
            + r" \\end{vmatrix}",\r
            rf"\\left\\langle {written} \\right\\rangle",\r
            vector_latex(cross),\r
        ],\r
    )\r
    return cross, step\r
\r
\r
def parallelogram_step(cross):\r
    area = length(cross)\r
    squares = " + ".join(f"{factor_latex(component)}^{{2}}" for component in cross)\r
    return area, make_step(\r
        "Area of the parallelogram",\r
        r"$|\\mathbf{a} \\times \\mathbf{b}| = |\\mathbf{a}| |\\mathbf{b}| \\sin\\theta$ is the area of the "\r
        r"parallelogram with sides $\\mathbf{a}$ and $\\mathbf{b}$ (base $|\\mathbf{a}|$, height "\r
        r"$|\\mathbf{b}| \\sin\\theta$). The triangle with those sides has half of it.",\r
        [r"|\\mathbf{a} \\times \\mathbf{b}|", rf"\\sqrt{{{squares}}}", to_latex(area)],\r
    )\r
\r
\r
def cross_check(a, b, cross, dot):\r
    """a × b must be perpendicular to a and to b, with |a × b|² equal to\r
    |a|²|b|² - (a · b)² (that is, |a|²|b|² sin²θ): three facts computed\r
    separately from the typed vectors."""\r
    perpendicular = sympy.simplify(cross.dot(a)) == 0 and sympy.simplify(cross.dot(b)) == 0\r
    squared = sympy.simplify(cross.dot(cross))\r
    expected = sympy.simplify(a.dot(a) * b.dot(b) - dot**2)\r
    if perpendicular and sympy.simplify(squared - expected) == 0:\r
        return {\r
            "status": "verified",\r
            "detail": rf"$\\mathbf{{a}} \\times \\mathbf{{b}}$ is perpendicular to both vectors (its dot products "\r
            rf"with $\\mathbf{{a}}$ and $\\mathbf{{b}}$ are $0$), and $|\\mathbf{{a}} \\times \\mathbf{{b}}|^2 = "\r
            rf"{to_latex(squared)}$ equals $|\\mathbf{{a}}|^2 |\\mathbf{{b}}|^2 - (\\mathbf{{a}} \\cdot \\mathbf{{b}})^2$, "\r
            r"as the cross product must.",\r
        }\r
    return {\r
        "status": "failed",\r
        "detail": "The cross product isn't perpendicular to both vectors, or its length is wrong. "\r
        "Treat this answer with caution.",\r
    }\r
\r
\r
def analyze_vectors(a, b):\r
    dot = sympy.simplify(a.dot(b))\r
    angle, angle_step = angle_result(a, b, dot)\r
    projection = projection_results(a, b, dot)\r
    results = [\r
        {"label": "Length of a", "latex": rf"|\\mathbf{{a}}| = {to_latex(length(a))}"},\r
        {"label": "Length of b", "latex": rf"|\\mathbf{{b}}| = {to_latex(length(b))}"},\r
        {"label": "Dot product", "latex": rf"\\mathbf{{a}} \\cdot \\mathbf{{b}} = {to_latex(dot)}"},\r
    ]\r
    if angle is not None:\r
        results.append(\r
            {"label": "Angle", "latex": rf"\\theta = {to_latex(angle)} \\approx {degrees(angle)}^\\circ"}\r
        )\r
    steps = [length_step(a, "a"), length_step(b, "b"), dot_product_step(a, b), angle_step]\r
    projection_vector = None\r
    if projection is not None:\r
        scalar, projection_vector, projection_step = projection\r
        results.append(\r
            {\r
                "label": "Scalar projection",\r
                "latex": rf"\\operatorname{{comp}}_{{\\mathbf{{b}}}} \\mathbf{{a}} = {to_latex(scalar)}",\r
            }\r
        )\r
        results.append(\r
            {\r
                "label": "Vector projection",\r
                "latex": rf"\\operatorname{{proj}}_{{\\mathbf{{b}}}} \\mathbf{{a}} = {vector_latex(projection_vector)}",\r
            }\r
        )\r
        steps.append(projection_step)\r
    cross, cross_step = cross_product_step(a, b)\r
    area, area_step = parallelogram_step(cross)\r
    results.append({"label": "Cross product", "latex": rf"\\mathbf{{a}} \\times \\mathbf{{b}} = {vector_latex(cross)}"})\r
    results.append(\r
        {"label": "Area of the parallelogram", "latex": rf"|\\mathbf{{a}} \\times \\mathbf{{b}}| = {to_latex(area)}"}\r
    )\r
    steps.extend([cross_step, area_step])\r
    return {\r
        "ok": True,\r
        "operation": "vectors",\r
        "aLatex": rf"\\mathbf{{a}} = {vector_latex(a)}",\r
        "bLatex": rf"\\mathbf{{b}} = {vector_latex(b)}",\r
        "results": results,\r
        "checks": [{"label": "Cross product", "check": cross_check(a, b, cross, dot)}],\r
        "steps": steps,\r
        "arrows": {\r
            "a": [float(component) for component in a],\r
            "b": [float(component) for component in b],\r
            "projection": None if projection_vector is None else [float(c) for c in projection_vector],\r
            "cross": [float(component) for component in cross],\r
        },\r
    }\r
`}),t=`/home/pyodide/python`;function n(n){for(let[r,i]of Object.entries(e)){let e=`${t}/${r.replace(`./python/`,``)}`;n.FS.mkdirTree(e.slice(0,e.lastIndexOf(`/`))),n.FS.writeFile(e,i)}return n.pyimport(`sys`).path.insert(0,t),n.pyimport(`mathlab.calculus`).run_request}const r=`https://cdn.jsdelivr.net/pyodide/v314.0.7/full/`;function i(e){self.postMessage(e)}async function a(){i({type:`progress`,message:`Downloading Python…`});let{loadPyodide:e}=await import(
/* @vite-ignore */
`${r}pyodide.mjs`),t=await e({indexURL:r});return i({type:`progress`,message:`Loading SymPy…`}),await t.loadPackage(`sympy`),n(t)}const o=a();o.then(()=>i({type:`ready`}),e=>i({type:`loadFailed`,error:String(e)})),self.onmessage=async e=>{let{id:t,...n}=e.data,r;try{let e=await o,a=e=>i({type:`solveProgress`,id:t,message:e});r=JSON.parse(e(JSON.stringify({...n,format:`latex`}),a))}catch(e){r={ok:!1,error:`The math engine failed: ${String(e)}`}}i({type:`response`,id:t,response:r})};