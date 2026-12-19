"""Run against a local MindLoop server with Python Playwright and Chromium."""
import os
import operator
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

URL = os.environ.get("MINDLOOP_URL", "http://127.0.0.1:3000")
OUTPUT = Path("test-results")
OUTPUT.mkdir(exist_ok=True)


def route(page, path):
    page.goto(f"{URL}/#{path}", wait_until="domcontentloaded", timeout=20000)
    expect(page.locator(".splash")).to_have_count(0)


def persisted(page):
    return page.evaluate("""() => {
        const id = JSON.parse(localStorage.getItem('mindloop.v1.session')) ?? 'demo';
        return JSON.parse(localStorage.getItem('mindloop.v1.state.' + id));
    }""")


def solve(page, box, puzzle):
    game = puzzle["game"]
    answer = puzzle["answer"]
    if "options" in puzzle:
        box.get_by_role("button", name=str(answer), exact=True).click()
    elif game == "visual":
        box.get_by_role("button", name=f"Tile {answer[0] + 1}", exact=True).wait_for()
        expect(box.get_by_role("button", name=f"Tile {answer[0] + 1}", exact=True)).to_be_enabled()
        for tile in answer:
            box.get_by_role("button", name=f"Tile {tile + 1}", exact=True).click()
        box.get_by_role("button", name="Check pattern").click()
    elif game == "recall":
        box.get_by_label("Enter the digits in order").fill(answer)
        box.get_by_role("button", name="Check digits").click()
    elif game == "odd":
        box.get_by_role("button", name=f"Tile {answer + 1} ", exact=False).click()
    elif game == "match":
        for symbol in dict.fromkeys(puzzle["tiles"]):
            for index, value in enumerate(puzzle["tiles"], start=1):
                if value == symbol:
                    box.get_by_role("button", name=f"Card {index} hidden", exact=True).click()
    elif game == "reaction":
        box.get_by_role("button", name="Start round").click()
        box.get_by_role("button", name="Tap now!").wait_for()
        page.wait_for_timeout(110)
        box.get_by_role("button", name="Tap now!").click()
    else:
        raise AssertionError(game)


def active_game(page):
    box = page.locator(".snap-game:not([inert]) .game-round")
    expect(box).to_have_count(1)
    return box


def engine(page, expression, input_value):
    return page.evaluate(
        "(async input => {const engine = await import('/src/games/engine.ts');"
        " const date = await import('/src/utils/date.ts'); return "
        + expression
        + ";})",
        input_value,
    )


def assert_width(page):
    assert page.locator("body").evaluate("e => e.scrollWidth === innerWidth")


def seed_demo_session(page):
    page.add_init_script("""
        if (!localStorage.getItem('mindloop.v1.session')) {
            localStorage.setItem('mindloop.v1.session', JSON.stringify('demo'));
        }
    """)


def check_welcome_pet(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    route(page, "/welcome")
    expect(page.get_by_role("heading", name="Make every scroll count.")).to_be_visible()
    expect(page.locator(".onboarding-card")).to_have_count(0)
    pet = page.get_by_role("button", name="Make Loop hop")
    expect(pet).to_have_attribute("data-corner", "top-left")
    assert pet.locator("img").evaluate("img => img.offsetWidth >= innerWidth * .75")
    bounds = pet.bounding_box()
    assert bounds["x"] < 0 and bounds["y"] < 0
    pet.tap()
    expect(pet).to_have_attribute("data-corner", "top-right")
    page.wait_for_function("el => el.getBoundingClientRect().left > innerWidth / 2", arg=pet.element_handle())
    expect(pet).to_have_attribute("data-corner", "bottom-right", timeout=6500)
    page.wait_for_function("el => el.getBoundingClientRect().top > innerHeight / 2", arg=pet.element_handle())
    page.wait_for_function("el => el.getBoundingClientRect().bottom > innerHeight", arg=pet.element_handle())
    pet.tap()
    expect(pet).to_have_attribute("data-corner", "bottom-left")
    assert_width(page)
    page.close()

    reduced = browser.new_page(viewport={"width": 320, "height": 640}, reduced_motion="reduce")
    reduced.clock.install()
    route(reduced, "/welcome")
    pet = reduced.get_by_role("button", name="Make Loop hop")
    expect(pet).to_have_attribute("data-corner", "top-left")
    reduced.clock.fast_forward(4000)
    expect(pet).to_have_attribute("data-corner", "top-left")
    pet.click()
    expect(pet).to_have_attribute("data-corner", "top-right")
    assert_width(reduced)
    reduced.close()
    print("Full-screen welcome, automatic hops, tap, and reduced motion passed")


def check_guest_access(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    route(page, "/daily")
    expect(page.get_by_role("heading", name="Make every scroll count.")).to_be_visible()
    expect(page.get_by_role("group", name="Continue to MindLoop").get_by_role("button")).to_have_count(2)
    expect(page.get_by_role("button", name="Continue with Google", exact=True)).to_be_visible()
    route(page, "/welcome/login")
    expect(page.get_by_role("button", name="Continue as guest", exact=True)).to_be_visible()
    page.get_by_role("button", name="Continue as guest", exact=True).tap()
    expect(page.get_by_role("heading", name="Your games")).to_be_visible()
    nav = page.get_by_role("navigation", name="Mobile navigation")
    expect(nav.get_by_role("link")).to_have_count(5)
    expect(page.locator(".home-stats, .daily-banner")).to_have_count(0)
    for label, heading in (("Feed", "Sign in to see the feed"), ("Ranks", "Sign in to compete"), ("Profile", "Make a profile with Loop")):
        nav.get_by_role("link", name=label, exact=True).tap()
        expect(page.get_by_role("heading", name=heading, exact=True)).to_be_visible()
        expect(page.get_by_role("img", name="Loop, the MindLoop pet")).to_be_visible()
        expect(nav.get_by_role("link")).to_have_count(5)
    page.get_by_role("link", name="Sign in", exact=True).tap()
    expect(page.get_by_role("button", name="Continue with Google", exact=True)).to_be_visible()
    page.get_by_role("button", name="Continue as guest", exact=True).tap()
    expect(page.get_by_role("heading", name="Your games")).to_be_visible()

    for path in ("/daily", "/daily/play", "/daily/results", "/multiplayer", "/leaderboard",
                 "/feed", "/profile", "/profile/edit", "/streak", "/shop", "/notifications", "/boss"):
        route(page, path)
        expect(page).to_have_url(f"{URL}/#{path}")
        expect(page.locator(".guest-gate")).to_be_visible()
        expect(page.locator(".game-round, .post, .profile-card, .podium")).to_have_count(0)
    route(page, "/onboarding")
    expect(page).to_have_url(f"{URL}/#/profile")
    expect(page.locator(".guest-gate")).to_be_visible()

    route(page, "/category/memory")
    expect(page.get_by_role("heading", name="Memory", exact=True, level=1)).to_be_visible()
    route(page, "/game/word")
    expect(page.get_by_role("link", name="Play now", exact=True)).to_be_visible()
    expect(page.get_by_role("heading", name="Game progression")).to_have_count(0)

    storage_key = "mindloop.v1.state.guest"
    before = page.evaluate("key => localStorage.getItem(key)", storage_key)
    for seed in ("guest-1", "guest-2", "guest-3"):
        route(page, f"/play?game=math&seed={seed}")
        box = active_game(page)
        expect(box.get_by_text("Practice", exact=True)).to_be_visible()
        expect(box.get_by_role("button", name="Save challenge")).to_have_count(0)
        expect(box.get_by_role("button", name="Share challenge")).to_have_count(0)
        left, symbol, right = box.locator(".question").inner_text().split()
        answer = {"+": operator.add, "−": operator.sub}[symbol](int(left), int(right))
        box.get_by_role("button", name=str(answer), exact=True).tap()
        expect(box.get_by_text("Nice work!", exact=True)).to_be_visible()
        expect(box.locator(".earnings")).to_have_count(0)
    assert page.evaluate("key => localStorage.getItem(key)", storage_key) == before
    assert_width(page)
    page.close()
    print("Guest limits, direct links, and reward-free practice passed")


def check_navigation_and_google(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    seed_demo_session(page)
    route(page, "/home")
    expect(page.get_by_role("heading", name="Your games")).to_be_visible()
    nav = page.get_by_role("navigation", name="Mobile navigation")
    initial_length = page.evaluate("history.length")
    for name, heading in (("Feed", "Feed"), ("Ranks", "Leaderboard"), ("Profile", "Your profile"), ("Home", "Your games")):
        nav.get_by_role("link", name=name, exact=True).tap()
        expect(page.get_by_role("heading", name=heading, level=1)).to_be_visible()
    assert page.evaluate("history.length") == initial_length

    page.get_by_role("link", name="More Memory games").tap()
    expect(page.get_by_role("heading", name="Memory", exact=True, level=1)).to_be_visible()
    page.get_by_role("link", name="Visual Memory", exact=False).filter(has=page.get_by_role("heading", name="Visual Memory", exact=True)).tap()
    expect(page.get_by_role("heading", name="Visual Memory", exact=True, level=1)).to_be_visible()
    assert page.evaluate("history.length") == initial_length + 1
    page.go_back(wait_until="domcontentloaded")
    expect(page.get_by_role("heading", name="Your games", level=1)).to_be_visible()

    page.get_by_role("link", name="More Memory games").tap()
    nav.get_by_role("link", name="Profile", exact=True).tap()
    expect(page.get_by_role("heading", name="Your profile", level=1)).to_be_visible()
    assert page.evaluate("history.length") == initial_length + 1
    edit = page.get_by_role("link", name="Edit profile", exact=True)
    assert "button" not in (edit.get_attribute("class") or "").split()
    edit.tap()
    expect(page.get_by_role("heading", name="Edit profile", level=1)).to_be_visible()
    page.get_by_role("link", name="Go back", exact=True).tap()
    expect(page.get_by_role("heading", name="Your profile", level=1)).to_be_visible()
    page.get_by_role("link", name="Settings", exact=True).tap()
    page.get_by_role("link", name="Design system", exact=True).tap()
    expect(page.get_by_role("heading", name="MindLoop design system")).to_be_visible()
    page.get_by_role("button", name="Open sample dialog").tap()
    expect(page.get_by_role("dialog", name="Sample dialog")).to_be_visible()
    page.get_by_role("button", name="Done", exact=True).tap()
    expect(page.get_by_role("dialog")).to_have_count(0)
    route(page, "/welcome")
    page.get_by_role("button", name="Continue with Google").tap()
    expect(page.get_by_role("heading", name="Make it yours")).to_be_visible()
    page.get_by_role("textbox", name="Username").fill("alexm")
    page.get_by_role("button", name="Continue", exact=True).tap()
    expect(page.get_by_role("alert")).to_contain_text("already taken")
    page.get_by_role("textbox", name="Username").fill("orbit.player")
    page.get_by_role("button", name="Ghost", exact=True).tap()
    page.get_by_role("button", name="Continue", exact=True).tap()
    expect(page.get_by_role("heading", name="What’s your primary goal?")).to_be_visible()
    profile = persisted(page)["profile"]
    assert profile["handle"] == "orbit.player" and profile["avatar"].endswith("loop-ghost.svg")
    route(page, "/welcome")
    page.get_by_role("button", name="Continue with Google").tap()
    expect(page.get_by_role("heading", name="What’s your primary goal?")).to_be_visible()
    assert_width(page)
    page.close()
    print("Navigation, design system, and Google profile setup passed")


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("MINDLOOP_CHROMIUM", "/usr/bin/chromium"),
            args=["--no-sandbox"],
        )
        check_welcome_pet(browser)
        check_guest_access(browser)
        check_navigation_and_google(browser)
        page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        page.set_default_timeout(9000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        seed_demo_session(page)
        route(page, "/home")
        expect(page.get_by_role("heading", name="Your games")).to_be_visible()
        expect(page.locator("html")).to_have_attribute("data-theme", "dark")
        expect(page.locator(".post")).to_have_count(0)
        stats = page.get_by_role("navigation", name="Your progress")
        expect(stats.get_by_role("link", name="7 Day streak")).to_be_visible()
        expect(stats.get_by_role("link", name="1,740 Total XP")).to_be_visible()
        expect(stats.get_by_role("link", name="340 MindCoins")).to_be_visible()
        expect(page.locator(".top-actions a")).to_have_count(1)
        expect(page.locator(".top-actions").get_by_role("link", name="Notifications", exact=False)).to_be_visible()
        expect(page.locator(".home-category .library-card")).to_have_count(3)
        expect(page.get_by_role("region", name="Memory", exact=True).get_by_role("article")).to_have_count(1)
        page.get_by_role("link", name="View challenge", exact=True).click()
        expect(page.get_by_role("heading", name="Daily Challenge", exact=True)).to_be_visible()
        expect(page.locator('.daily-banner svg[data-art="daily"]')).to_be_visible()
        assert page.locator(".daily-banner").evaluate("el => getComputedStyle(el).backgroundImage === 'none'")
        page.get_by_role("link", name="Go back").click()
        page.get_by_role("link", name="More Memory games").click()
        expect(page.get_by_role("heading", name="Memory", exact=True)).to_be_visible()
        expect(page.locator('.library-detail-art svg[data-art="Memory"]')).to_be_visible()
        expect(page.locator(".library-card")).to_have_count(3)
        artwork = page.locator(".library-card-art svg").evaluate_all("items => items.map(item => item.innerHTML)")
        assert len(set(artwork)) == 3
        page.get_by_role("link", name="Visual Memory", exact=False).filter(has=page.get_by_role("heading", name="Visual Memory", exact=True)).click()
        expect(page.locator('.library-detail-art svg[data-art="visual"]')).to_be_visible()
        route(page, "/home")
        page.get_by_role("button", name="Choose game categories").click()
        choices = page.get_by_role("dialog", name="Choose your categories")
        choices.get_by_role("button", name="Mathematics", exact=True).click()
        choices.get_by_role("button", name="Logic", exact=True).click()
        choices.get_by_role("button", name="Save categories").click()
        page.reload()
        expect(page.locator(".home-category")).to_have_count(1)
        expect(page.get_by_role("region", name="Memory", exact=True).get_by_role("link", name="Play Visual Memory", exact=True)).to_be_visible()
        page.screenshot(path=str(OUTPUT / "cards-home-390.png"))
        page.get_by_role("navigation", name="Mobile navigation").get_by_role("link", name="Feed", exact=True).click()
        expect(page.get_by_role("heading", name="Feed")).to_be_visible()
        expect(page.locator(".post").first).to_be_visible()
        expect(page.get_by_role("heading", name="Your games")).to_have_count(0)
        page.screenshot(path=str(OUTPUT / "feed-390.png"))
        assert_width(page)

        route(page, "/welcome")
        page.get_by_role("button", name="Continue with Google", exact=True).tap()
        page.get_by_role("textbox", name="Username").fill("riley")
        page.get_by_role("button", name="Continue", exact=True).tap()
        onboarding = [
            "Improve memory", "30–60 minutes", "Memory", "5 minutes", "Instagram",
            "Enable simulated permission",
        ]
        for index, choice in enumerate(onboarding):
            page.get_by_role("button", name=choice, exact=True).click()
            page.get_by_role("button", name="Start playing" if index == 5 else "Continue", exact=True).click()
        expect(active_game(page).get_by_text("Visual Memory", exact=True)).to_be_visible()
        assert persisted(page)["onboarding"]["duration"] == 5

        for game in ("math", "visual", "pattern", "color", "recall", "odd", "match", "logic", "reaction", "trivia"):
            print(f"Checking {game}", flush=True)
            route(page, f"/play?game={game}&seed=qa-suite&difficulty=1")
            puzzle = engine(page, "engine.generate(input, 1, 'qa-suite')", game)
            box = active_game(page)
            if game == "math":
                page.screenshot(path=str(OUTPUT / "mono-play-390.png"))
                expect(page.locator(".play-arrows")).to_have_count(0)
                box.get_by_role("button", name="Reveal hint").click()
                expect(box.get_by_text(puzzle["hint"])).to_be_visible()
                box.get_by_role("button", name="Save challenge").click()
            solve(page, box, puzzle)
            expect(box.get_by_text("Nice work!", exact=True)).to_be_visible()
            assert_width(page)
        saved = persisted(page)
        assert len(saved["wins"]) == 10 and saved["coins"] == 50 and saved["xp"] == 200
        assert "first" in saved["achievements"] and len(saved["streakDays"]) == 1

        route(page, "/profile")
        page.get_by_role("button", name="First Loop Earned").click()
        page.get_by_role("button", name="Publish to feed").click()
        page.get_by_role("link", name="View feed").click()
        expect(page.get_by_text("I unlocked First Loop on MindLoop!")).to_be_visible()
        first = page.get_by_role("article").first
        first.get_by_role("button", name="Like post").click()
        expect(first.get_by_role("button", name="Unlike post")).to_be_visible()
        first.get_by_role("button", name="View comments").click()
        page.get_by_role("textbox", name="Add a comment").fill("One loop down")
        page.get_by_role("button", name="Post", exact=True).click()
        expect(page.get_by_text("One loop down")).to_be_visible()
        page.get_by_role("button", name="Close dialog").click()
        first.get_by_role("button", name="Save post").click()
        page.get_by_role("button", name="Saved", exact=True).click()
        expect(first.get_by_text("I unlocked First Loop on MindLoop!")).to_be_visible()

        route(page, "/daily")
        expect(page.get_by_role("heading", name="Daily Challenge")).to_be_visible()
        page.get_by_role("link", name="Start workout", exact=True).click()
        daily = engine(page, "engine.dailyChallenges(date.dayKey())", None)
        for index, puzzle in enumerate(daily):
            solve(page, page.locator(".game-round"), puzzle)
            if page.get_by_role("dialog", name="Level up!").is_visible():
                page.get_by_role("button", name="Close dialog").click()
            page.get_by_role("button", name="View results" if index == len(daily) - 1 else "Next challenge", exact=True).click()
        expect(page.get_by_role("heading", name="Workout complete!")).to_be_visible()
        daily_state = persisted(page)
        assert len(daily_state["daily"]) == 1 and daily_state["coins"] == 140
        daily_xp = daily_state["xp"]
        page.get_by_role("link", name="Replay workout").click()
        page.get_by_role("button", name="Replay workout").click()
        solve(page, page.locator(".game-round"), daily[0])
        expect(page.get_by_text("Challenge replayed", exact=True)).to_be_visible()
        assert persisted(page)["coins"] == 140 and persisted(page)["xp"] == daily_xp

        route(page, "/streak")
        expect(page.get_by_role("heading", name="1-day streak")).to_be_visible()
        route(page, "/shop")
        page.locator(".shop-item").filter(has_text="Studio profile theme").get_by_role("button").click()
        page.get_by_role("button", name="Confirm purchase").click()
        page.get_by_role("button", name="Inventory", exact=True).click()
        page.locator(".shop-item").filter(has_text="Studio profile theme").get_by_role("button", name="Activate", exact=True).click()
        assert persisted(page)["coins"] == 65
        assert "profile" in persisted(page)["activeRewards"]
        route(page, "/profile/edit")
        page.get_by_label("Bio").fill("Here for small wins.")
        page.get_by_role("button", name="Save changes").click()
        route(page, "/profile")
        expect(page.get_by_text("Here for small wins.")).to_be_visible()
        expect(page.locator(".profile-cover")).to_have_class("profile-cover violet")

        route(page, "/interruptions")
        page.get_by_role("button", name="Preview interruption").click()
        page.get_by_role("button", name="Continue to app").click()
        assert persisted(page)["decisions"][0]["action"] == "continue"
        page.get_by_role("button", name="Preview interruption").click()
        page.get_by_role("button", name="Play a quick challenge").click()
        expect(page.get_by_role("heading", name="Play", exact=True)).to_be_visible()
        assert persisted(page)["decisions"][0]["action"] == "play"
        active_game(page).get_by_role("button", name="Skip challenge", exact=True).click()
        expect(page.locator(".play-position")).to_contain_text("2")
        page.wait_for_function("""() => {
            const view = document.querySelector('.play-viewport');
            return view && Math.abs(view.scrollTop - view.children[1].offsetTop) < 2;
        }""")
        active_game(page).get_by_role("button", name="Previous challenge", exact=True).click()
        expect(page.locator(".play-position")).to_contain_text("1")
        route(page, "/play?game=math&seed=touch")
        expect(page.get_by_text("Mental Maths", exact=True).first).to_be_visible()
        cdp = page.context.new_cdp_session(page)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 130, "y": 635}]})
        for y in range(615, 130, -25):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": 130, "y": y}]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        expect(page.locator(".play-position")).to_contain_text("2")
        expect(active_game(page).get_by_text("Visual Memory", exact=True)).to_be_visible()

        route(page, "/multiplayer")
        page.get_by_role("button", name="Find opponent").click()
        expect(page.locator(".game-round")).to_be_visible(timeout=6500)
        equation = page.locator(".question").inner_text().replace("−", "-").replace("×", "*")
        assert all(ch in "0123456789 +-*" for ch in equation)
        page.locator(".game-round").get_by_role("button", name=str({"+" : operator.add, "-" : operator.sub, "*" : operator.mul}[equation.split()[1]](int(equation.split()[0]), int(equation.split()[2]))), exact=True).click()
        expect(page.get_by_role("heading", name="You won!")).to_be_visible()
        assert persisted(page)["coins"] == 85

        route(page, "/settings")
        page.get_by_role("button", name="Dark", exact=True).click()
        expect(page.locator("html")).to_have_attribute("data-theme", "dark")
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-theme", "dark")
        for path in ("/explore", "/leaderboard", "/wellbeing", "/performance", "/notifications", "/progress"):
            route(page, path)
            expect(page.locator("h1")).to_be_visible()
            assert_width(page)
        route(page, "/settings")
        page.get_by_role("button", name="Log out", exact=True).click()
        page.get_by_role("dialog").get_by_role("button", name="Log out", exact=True).click()
        page.get_by_role("button", name="Continue with Google", exact=True).click()
        expect(page.get_by_role("heading", name="Your games")).to_be_visible()
        assert persisted(page)["coins"] == 85

        desktop = browser.new_page(viewport={"width": 1440, "height": 900})
        desktop.on("pageerror", lambda error: errors.append(str(error)))
        seed_demo_session(desktop)
        route(desktop, "/feed")
        desktop.screenshot(path=str(OUTPUT / "feed-1440.png"))
        assert_width(desktop)
        route(desktop, "/play?seed=qa-suite&game=math")
        desktop.screenshot(path=str(OUTPUT / "play-1440.png"))
        desktop.locator(".play-viewport").hover()
        desktop.mouse.wheel(0, 620)
        expect(desktop.locator(".play-position")).to_contain_text("2")
        assert_width(desktop)
        route(desktop, "/notifications")
        desktop.get_by_role("button", name="Mark all as read").click()
        desktop.get_by_role("button", name="Unread", exact=True).click()
        expect(desktop.get_by_role("heading", name="You’re all caught up")).to_be_visible()
        for width, height in ((320, 640), (768, 1024), (1024, 768)):
            desktop.set_viewport_size({"width": width, "height": height})
            for path in ("/home", "/feed", "/daily", "/leaderboard", "/play", "/shop", "/profile"):
                route(desktop, path)
                expect(desktop.locator("h1")).to_be_visible()
                assert_width(desktop)
        assert not errors, errors
        print("Browser journey passed at 390×844 and 1440×900")
        browser.close()


if __name__ == "__main__":
    main()
