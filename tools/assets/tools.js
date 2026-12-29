/* Shared helpers + calculator engines for the traffic-funnels batch 1 pages.
   Engines are pure functions so they can be tested from Node against hand-worked cases. */
(function (root) {
  "use strict";
  var E = {};
  function num(v) { var n = typeof v === "number" ? v : parseFloat(String(v).replace(/[$,\s]/g, "")); return isFinite(n) ? n : NaN; }
  E.num = num;
  function bad(msg) { return { ok: false, error: msg }; }

  // 1. 50/30/20 split of monthly take-home pay
  E.split503020 = function (income) {
    income = num(income);
    if (!(income > 0)) return bad("Enter your monthly take-home pay as a number greater than 0.");
    return { ok: true, needs: income * 0.5, wants: income * 0.3, savings: income * 0.2, income: income };
  };

  // 2. Pay frequency converter. Input: amount per paycheck OR annual amount.
  E.PAYS_PER_YEAR = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12, annual: 1 };
  E.payFrequency = function (amount, freq) {
    amount = num(amount);
    var ppy = E.PAYS_PER_YEAR[freq];
    if (!(amount > 0)) return bad("Enter an amount greater than 0.");
    if (!ppy) return bad("Choose how often you are paid.");
    var annual = amount * ppy;
    return { ok: true, annual: annual, weekly: annual / 52, biweekly: annual / 26, semimonthly: annual / 24, monthly: annual / 12 };
  };

  // 3. Subscription cost. items: [{name, cost, period}] period in per-year counts
  E.PERIODS_PER_YEAR = { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 };
  E.subscriptions = function (items) {
    var rows = [], yearly = 0, counted = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var c = num(it.cost);
      if (it.cost === "" || it.cost === null || it.cost === undefined) continue;
      if (!(c >= 0)) return bad("Costs must be numbers of 0 or more.");
      var p = E.PERIODS_PER_YEAR[it.period];
      if (!p) return bad("Choose a billing period for each cost.");
      var y = c * p;
      yearly += y; counted++;
      rows.push({ name: it.name || "Item " + (i + 1), cost: c, period: it.period, yearly: y, monthly: y / 12 });
    }
    if (!counted) return bad("Enter at least one cost.");
    return { ok: true, rows: rows, yearly: yearly, monthly: yearly / 12, fiveYear: yearly * 5 };
  };

  // 4. Emergency fund
  E.emergencyFund = function (expenses, months, saved, monthlySave) {
    expenses = num(expenses); months = num(months); saved = num(saved); monthlySave = num(monthlySave);
    if (!(expenses > 0)) return bad("Enter your essential monthly expenses.");
    if (!(months > 0)) return bad("Enter how many months of expenses you want to cover.");
    if (!(saved >= 0)) saved = 0;
    var target = expenses * months;
    var gap = Math.max(0, target - saved);
    var out = { ok: true, target: target, gap: gap, saved: saved, pct: Math.min(100, (saved / target) * 100) };
    if (monthlySave > 0) out.monthsToGo = gap === 0 ? 0 : Math.ceil(gap / monthlySave - 1e-9);
    return out;
  };

  // 5. Savings goal with optional annual interest compounded monthly
  E.savingsGoal = function (goal, saved, months, apr) {
    goal = num(goal); saved = num(saved); months = num(months); apr = num(apr);
    if (!(goal > 0)) return bad("Enter a savings goal greater than 0.");
    if (!(saved >= 0)) saved = 0;
    if (!(months >= 1) || Math.floor(months) !== months) return bad("Enter the number of months as a whole number, 1 or more.");
    if (!(apr >= 0)) apr = 0;
    var gap = Math.max(0, goal - saved);
    var r = apr / 100 / 12;
    var plain = gap / months;
    var withInterest;
    if (r === 0) withInterest = plain;
    else {
      var grown = saved * Math.pow(1 + r, months);
      var need = Math.max(0, goal - grown);
      withInterest = need * r / (Math.pow(1 + r, months) - 1);
    }
    return { ok: true, gap: gap, monthly: plain, monthlyWithInterest: withInterest, weekly: plain * 12 / 52, perPaycheckBiweekly: plain * 12 / 26, apr: apr };
  };

  // 6. Debt-to-income ratio
  E.dti = function (grossMonthly, debts) {
    grossMonthly = num(grossMonthly);
    if (!(grossMonthly > 0)) return bad("Enter your gross (before-tax) monthly income.");
    var total = 0;
    for (var i = 0; i < debts.length; i++) {
      if (debts[i] === "" || debts[i] === null || debts[i] === undefined) continue;
      var d = num(debts[i]);
      if (!(d >= 0)) return bad("Debt payments must be numbers of 0 or more.");
      total += d;
    }
    return { ok: true, totalDebt: total, ratio: (total / grossMonthly) * 100 };
  };

  // 7. Net worth
  E.netWorth = function (assets, liabilities) {
    function sum(list) {
      var t = 0;
      for (var i = 0; i < list.length; i++) {
        if (list[i] === "" || list[i] === null || list[i] === undefined) continue;
        var v = num(list[i]);
        if (!(v >= 0)) return NaN;
        t += v;
      }
      return t;
    }
    var a = sum(assets), l = sum(liabilities);
    if (isNaN(a) || isNaN(l)) return bad("Values must be numbers of 0 or more.");
    return { ok: true, assets: a, liabilities: l, netWorth: a - l };
  };

  // 8. Sinking funds. funds: [{name, cost, saved, months}]
  E.sinkingFunds = function (funds) {
    var rows = [], totalMonthly = 0, totalTarget = 0, counted = 0;
    for (var i = 0; i < funds.length; i++) {
      var f = funds[i];
      if (f.cost === "" || f.cost === null || f.cost === undefined) continue;
      var cost = num(f.cost), saved = num(f.saved), months = num(f.months);
      if (!(saved >= 0)) saved = 0;
      if (!(cost >= 0)) return bad("Costs must be numbers of 0 or more.");
      if (!(months >= 1) || Math.floor(months) !== months) return bad("Months until each cost must be a whole number, 1 or more.");
      var gap = Math.max(0, cost - saved);
      var monthly = gap / months;
      totalMonthly += monthly; totalTarget += cost; counted++;
      rows.push({ name: f.name || "Fund " + (i + 1), cost: cost, saved: saved, months: months, gap: gap, monthly: monthly });
    }
    if (!counted) return bad("Enter at least one upcoming cost.");
    return { ok: true, rows: rows, totalMonthly: totalMonthly, totalTarget: totalTarget, perBiweeklyPaycheck: totalMonthly * 12 / 26 };
  };

  // 9. Side-hustle true hourly rate
  E.sideHustleHourly = function (revenue, fees, expenses, hours, miles, mileageRateCents) {
    revenue = num(revenue); fees = num(fees); expenses = num(expenses); hours = num(hours); miles = num(miles); mileageRateCents = num(mileageRateCents);
    if (!(revenue >= 0)) return bad("Enter what the side hustle paid you (0 or more).");
    if (!(hours > 0)) return bad("Enter the hours you worked, including unpaid time like driving and prep.");
    fees = fees >= 0 ? fees : 0; expenses = expenses >= 0 ? expenses : 0; miles = miles >= 0 ? miles : 0; mileageRateCents = mileageRateCents >= 0 ? mileageRateCents : 0;
    var mileageCost = miles * mileageRateCents / 100;
    var net = revenue - fees - expenses - mileageCost;
    return { ok: true, mileageCost: mileageCost, net: net, hourly: net / hours, keptPct: revenue > 0 ? (net / revenue) * 100 : 0 };
  };

  // 10. Tax set-aside planner (user picks the percentage)
  E.taxSetAside = function (income, pct, alreadySaved) {
    income = num(income); pct = num(pct); alreadySaved = num(alreadySaved);
    if (!(income >= 0)) return bad("Enter the side income you received (0 or more).");
    if (!(pct >= 0 && pct <= 100)) return bad("Enter a set-aside percentage between 0 and 100.");
    if (!(alreadySaved >= 0)) alreadySaved = 0;
    var setAside = income * pct / 100;
    return { ok: true, setAside: setAside, keep: income - setAside, stillToSave: Math.max(0, setAside - alreadySaved) };
  };

  // 15. Compound growth with monthly contributions, compounded monthly
  E.compoundGrowth = function (start, monthly, annualRate, years) {
    start = num(start); monthly = num(monthly); annualRate = num(annualRate); years = num(years);
    if (!(start >= 0)) start = 0;
    if (!(monthly >= 0)) monthly = 0;
    if (!(annualRate >= 0)) return bad("Enter an annual rate of 0 or more.");
    if (!(years >= 1) || Math.floor(years) !== years || years > 100) return bad("Enter the number of years as a whole number from 1 to 100.");
    var r = annualRate / 100 / 12, bal = start, contributed = start, rows = [];
    for (var y = 1; y <= years; y++) {
      for (var m = 0; m < 12; m++) { bal = bal * (1 + r) + monthly; contributed += monthly; }
      rows.push({ year: y, contributed: contributed, balance: bal, growth: bal - contributed });
    }
    return { ok: true, balance: bal, contributed: contributed, growth: bal - contributed, rows: rows };
  };

  // 16. Rule of 72
  E.ruleOf72 = function (rate, principal) {
    rate = num(rate); principal = num(principal);
    if (!(rate > 0)) return bad("Enter an annual rate greater than 0.");
    var approx = 72 / rate;
    var exact = Math.log(2) / Math.log(1 + rate / 100);
    var out = { ok: true, approxYears: approx, exactYears: exact };
    if (principal > 0) out.doubled = principal * 2;
    return out;
  };

  // 17. Drawdown recovery
  E.drawdownRecovery = function (lossPct) {
    lossPct = num(lossPct);
    if (!(lossPct > 0 && lossPct < 100)) return bad("Enter a loss between 0 and 100 percent (not including 0 or 100).");
    var L = lossPct / 100;
    return { ok: true, gainNeededPct: (L / (1 - L)) * 100, remaining: 100 * (1 - L) };
  };

  // 18. Position size from account risk
  E.positionSize = function (account, riskPct, entry, stop) {
    account = num(account); riskPct = num(riskPct); entry = num(entry); stop = num(stop);
    if (!(account > 0)) return bad("Enter an account size greater than 0.");
    if (!(riskPct > 0 && riskPct <= 100)) return bad("Enter a risk percentage above 0 and up to 100.");
    if (!(entry > 0) || !(stop >= 0)) return bad("Enter the entry price and the stop price.");
    if (entry === stop) return bad("The stop price must be different from the entry price.");
    var riskDollars = account * riskPct / 100;
    var perShare = Math.abs(entry - stop);
    var shares = Math.floor(riskDollars / perShare + 1e-9);
    return { ok: true, riskDollars: riskDollars, perShare: perShare, shares: shares, positionValue: shares * entry, actualRisk: shares * perShare, direction: stop < entry ? "long" : "short" };
  };

  // 19. Dollar-cost averaging over a price series
  E.dca = function (amount, prices) {
    amount = num(amount);
    if (!(amount > 0)) return bad("Enter the amount invested each time.");
    var shares = 0, invested = 0, rows = [];
    for (var i = 0; i < prices.length; i++) {
      if (prices[i] === "" || prices[i] === null || prices[i] === undefined) continue;
      var p = num(prices[i]);
      if (!(p > 0)) return bad("Each price must be greater than 0.");
      var s = amount / p;
      shares += s; invested += amount;
      rows.push({ n: rows.length + 1, price: p, shares: s, totalShares: shares });
    }
    if (rows.length < 1) return bad("Enter at least one price.");
    var last = rows[rows.length - 1].price;
    return { ok: true, rows: rows, invested: invested, shares: shares, avgCost: invested / shares, value: shares * last, lastPrice: last };
  };

  // 20. Fee drag: compare growth with two annual fee levels
  E.feeDrag = function (start, monthly, grossReturn, feeA, feeB, years) {
    start = num(start); monthly = num(monthly); grossReturn = num(grossReturn); feeA = num(feeA); feeB = num(feeB); years = num(years);
    if (!(grossReturn > -100)) return bad("Enter an assumed annual return.");
    if (!(feeA >= 0) || !(feeB >= 0)) return bad("Fees must be 0 or more.");
    var a = E.compoundGrowth(start, monthly, Math.max(-99.99, grossReturn - feeA), years);
    var b = E.compoundGrowth(start, monthly, Math.max(-99.99, grossReturn - feeB), years);
    if (!a.ok) return a;
    return { ok: true, balanceA: a.balance, balanceB: b.balance, difference: a.balance - b.balance, contributed: a.contributed, netA: grossReturn - feeA, netB: grossReturn - feeB };
  };

  // 23. Bid-ask spread cost
  E.spreadCost = function (bid, ask, shares) {
    bid = num(bid); ask = num(ask); shares = num(shares);
    if (!(bid > 0) || !(ask > 0)) return bad("Enter the bid and ask prices.");
    if (ask < bid) return bad("The ask price is normally higher than the bid. Check the two prices.");
    if (!(shares > 0)) return bad("Enter the number of shares.");
    var spread = ask - bid, mid = (ask + bid) / 2;
    return { ok: true, spread: spread, spreadPct: (spread / mid) * 100, roundTrip: spread * shares, mid: mid, costToBuy: ask * shares };
  };

  // 24. Inflation purchasing power
  E.inflation = function (amount, rate, years) {
    amount = num(amount); rate = num(rate); years = num(years);
    if (!(amount > 0)) return bad("Enter an amount greater than 0.");
    if (!(rate > -100)) return bad("Enter an annual inflation rate.");
    if (!(years >= 1) || Math.floor(years) !== years || years > 100) return bad("Enter years as a whole number from 1 to 100.");
    var factor = Math.pow(1 + rate / 100, years);
    return { ok: true, futureCost: amount * factor, purchasingPower: amount / factor, lostPct: (1 - 1 / factor) * 100 };
  };

  root.TFCalc = E;
})(typeof window !== "undefined" ? window : globalThis);

/* ---------- DOM wiring (browser only) ---------- */
if (typeof document !== "undefined") {
  (function () {
    var E = window.TFCalc;
    function $(id) { return document.getElementById(id); }
    function val(id) { var el = $(id); return el ? el.value : ""; }
    function money(n) { return (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function pct(n, d) { return n.toLocaleString("en-US", { minimumFractionDigits: d === undefined ? 1 : d, maximumFractionDigits: d === undefined ? 1 : d }) + "%"; }
    function nfmt(n, d) { return n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
    function kv(label, value) { return '<div class="kv"><span>' + label + "</span><span>" + value + "</span></div>"; }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    function show(res, html) {
      var box = $("results");
      if (!box) return;
      box.innerHTML = res && res.ok === false ? '<p class="error" role="alert">' + esc(res.error) + "</p>" : html;
      box.hidden = false;
    }
    function rowsFrom(prefix, fields, count) {
      var out = [];
      for (var i = 1; i <= count; i++) {
        var o = {};
        fields.forEach(function (f) { o[f] = val(prefix + i + "-" + f); });
        out.push(o);
      }
      return out;
    }

    var handlers = {
      split503020: function () {
        var r = E.split503020(val("income"));
        show(r, r.ok && ("<h3>Your monthly split</h3>" + kv("Needs (50%)", money(r.needs)) + kv("Wants (30%)", money(r.wants)) + kv("Savings and debt payoff (20%)", money(r.savings))));
      },
      payFrequency: function () {
        var r = E.payFrequency(val("amount"), val("freq"));
        show(r, r.ok && ("<h3>Same pay, shown by period</h3>" + kv("Per year", money(r.annual)) + kv("Per month (average)", money(r.monthly)) + kv("Twice a month (semimonthly)", money(r.semimonthly)) + kv("Every two weeks (biweekly)", money(r.biweekly)) + kv("Every week", money(r.weekly))));
      },
      subscriptions: function () {
        var r = E.subscriptions(rowsFrom("s", ["name", "cost", "period"], 10));
        if (!r.ok) return show(r);
        var t = '<div class="table-scroll"><table><thead><tr><th>Item</th><th>Cost per year</th><th>Per month</th></tr></thead><tbody>';
        r.rows.forEach(function (x) { t += "<tr><td>" + esc(x.name) + "</td><td>" + money(x.yearly) + "</td><td>" + money(x.monthly) + "</td></tr>"; });
        t += "</tbody></table></div>";
        show(r, "<h3>What these cost together</h3>" + kv("Per year", money(r.yearly)) + kv("Per month (average)", money(r.monthly)) + kv("Over 5 years, if nothing changes", money(r.fiveYear)) + t);
      },
      emergencyFund: function () {
        var r = E.emergencyFund(val("expenses"), val("months"), val("saved"), val("monthlySave"));
        if (!r.ok) return show(r);
        var h = "<h3>Your emergency fund target</h3>" + kv("Target", money(r.target)) + kv("Saved so far", money(r.saved)) + kv("Still to save", money(r.gap)) + kv("Progress", pct(r.pct, 0));
        if (r.monthsToGo !== undefined) h += kv("Months to reach the target at your monthly amount", r.monthsToGo);
        h += '<div class="progress" aria-hidden="true"><div style="width:' + r.pct.toFixed(0) + '%"></div></div>';
        show(r, h);
      },
      savingsGoal: function () {
        var r = E.savingsGoal(val("goal"), val("saved"), val("months"), val("apr"));
        if (!r.ok) return show(r);
        var h = "<h3>What to set aside</h3>" + kv("Still needed", money(r.gap)) + kv("Each month, no interest", money(r.monthly)) + kv("Each week, no interest", money(r.weekly)) + kv("Each biweekly paycheck, no interest", money(r.perPaycheckBiweekly));
        if (r.apr > 0) h += kv("Each month if savings earn " + pct(r.apr, 2) + " a year", money(r.monthlyWithInterest));
        show(r, h);
      },
      dti: function () {
        var debts = [];
        for (var i = 1; i <= 8; i++) debts.push(val("d" + i));
        var r = E.dti(val("gross"), debts);
        show(r, r.ok && ("<h3>Your debt-to-income ratio</h3><p class=\"big\">" + pct(r.ratio) + "</p>" + kv("Monthly debt payments", money(r.totalDebt)) + kv("Gross monthly income", money(E.num(val("gross"))))));
      },
      netWorth: function () {
        var a = [], l = [];
        for (var i = 1; i <= 8; i++) { a.push(val("a" + i)); l.push(val("l" + i)); }
        var r = E.netWorth(a, l);
        show(r, r.ok && ("<h3>Your net worth</h3><p class=\"big\">" + money(r.netWorth) + "</p>" + kv("Total assets", money(r.assets)) + kv("Total debts", money(r.liabilities))));
      },
      sinkingFunds: function () {
        var r = E.sinkingFunds(rowsFrom("f", ["name", "cost", "saved", "months"], 8));
        if (!r.ok) return show(r);
        var t = '<div class="table-scroll"><table><thead><tr><th>Fund</th><th>Still needed</th><th>Months</th><th>Set aside each month</th></tr></thead><tbody>';
        r.rows.forEach(function (x) { t += "<tr><td>" + esc(x.name) + "</td><td>" + money(x.gap) + "</td><td>" + x.months + "</td><td>" + money(x.monthly) + "</td></tr>"; });
        t += "</tbody></table></div>";
        show(r, "<h3>Monthly sinking-fund plan</h3>" + kv("Total to set aside each month", money(r.totalMonthly)) + kv("Per biweekly paycheck", money(r.perBiweeklyPaycheck)) + t);
      },
      sideHustleHourly: function () {
        var r = E.sideHustleHourly(val("revenue"), val("fees"), val("expenses"), val("hours"), val("miles"), val("rate"));
        if (!r.ok) return show(r);
        show(r, "<h3>What you kept</h3>" + kv("Estimated vehicle cost for the miles entered", money(r.mileageCost)) + kv("Left after fees, expenses and vehicle cost", money(r.net)) + '<div class="kv"><span>Per hour worked</span><span class="big">' + money(r.hourly) + "</span></div>" + kv("Share of revenue kept", pct(r.keptPct)));
      },
      taxSetAside: function () {
        var r = E.taxSetAside(val("income"), val("pct"), val("already"));
        show(r, r.ok && ("<h3>Set-aside plan</h3>" + kv("Move to your tax savings", money(r.setAside)) + kv("Left for spending or the business", money(r.keep)) + kv("Still to move, after what you already saved", money(r.stillToSave))));
      },
      compoundGrowth: function () {
        var r = E.compoundGrowth(val("start"), val("monthly"), val("rate"), val("years"));
        if (!r.ok) return show(r);
        var t = '<details><summary>Year-by-year table</summary><div class="table-scroll"><table><thead><tr><th>Year</th><th>You put in</th><th>Growth</th><th>Balance</th></tr></thead><tbody>';
        r.rows.forEach(function (x) { t += "<tr><td>" + x.year + "</td><td>" + money(x.contributed) + "</td><td>" + money(x.growth) + "</td><td>" + money(x.balance) + "</td></tr>"; });
        t += "</tbody></table></div></details>";
        show(r, "<h3>Hypothetical result</h3><p class=\"big\">" + money(r.balance) + "</p>" + kv("Total you put in", money(r.contributed)) + kv("Growth from compounding", money(r.growth)) + t);
      },
      ruleOf72: function () {
        var r = E.ruleOf72(val("rate"), val("principal"));
        if (!r.ok) return show(r);
        var h = "<h3>Years to double</h3><p class=\"big\">" + nfmt(r.approxYears, 1) + " years</p>" + kv("Rule of 72 estimate (72 ÷ rate)", nfmt(r.approxYears, 2) + " years") + kv("Exact calculation with annual compounding", nfmt(r.exactYears, 2) + " years");
        if (r.doubled) h += kv("Doubled amount", money(r.doubled));
        show(r, h);
      },
      drawdownRecovery: function () {
        var r = E.drawdownRecovery(val("loss"));
        if (!r.ok) return show(r);
        var loss = E.num(val("loss"));
        show(r, "<h3>Gain needed to get back to even</h3><p class=\"big\">" + pct(r.gainNeededPct) + "</p>" + kv("A $100 balance after a " + pct(loss) + " loss", money(r.remaining)) + kv("Gain needed on what is left", pct(r.gainNeededPct)));
      },
      positionSize: function () {
        var r = E.positionSize(val("account"), val("risk"), val("entry"), val("stop"));
        if (!r.ok) return show(r);
        show(r, "<h3>Position size</h3><p class=\"big\">" + nfmt(r.shares, 0) + " shares</p>" + kv("Amount at risk (" + pct(E.num(val("risk")), 2) + " of account)", money(r.riskDollars)) + kv("Risk per share (entry to stop)", money(r.perShare)) + kv("Position value at entry", money(r.positionValue)) + kv("Actual amount lost if the stop fills at the stop price", money(r.actualRisk)) + kv("Stop is", r.direction === "long" ? "below entry" : "above entry"));
      },
      dca: function () {
        var prices = [];
        for (var i = 1; i <= 12; i++) prices.push(val("p" + i));
        var r = E.dca(val("amount"), prices);
        if (!r.ok) return show(r);
        var t = '<div class="table-scroll"><table><thead><tr><th>#</th><th>Price</th><th>Shares bought</th><th>Total shares</th></tr></thead><tbody>';
        r.rows.forEach(function (x) { t += "<tr><td>" + x.n + "</td><td>" + money(x.price) + "</td><td>" + nfmt(x.shares, 4) + "</td><td>" + nfmt(x.totalShares, 4) + "</td></tr>"; });
        t += "</tbody></table></div>";
        show(r, "<h3>Dollar-cost averaging result</h3>" + kv("Total invested", money(r.invested)) + kv("Total shares", nfmt(r.shares, 4)) + kv("Average cost per share", money(r.avgCost)) + kv("Value at the last price entered", money(r.value)) + t);
      },
      feeDrag: function () {
        var r = E.feeDrag(val("start"), val("monthly"), val("gross"), val("feeA"), val("feeB"), val("years"));
        if (!r.ok) return show(r);
        show(r, "<h3>Hypothetical balances</h3>" + kv("With annual fee A (" + pct(E.num(val("feeA")), 2) + ")", money(r.balanceA)) + kv("With annual fee B (" + pct(E.num(val("feeB")), 2) + ")", money(r.balanceB)) + kv("Difference", money(Math.abs(r.difference))) + kv("Total you put in", money(r.contributed)));
      },
      spreadCost: function () {
        var r = E.spreadCost(val("bid"), val("ask"), val("shares"));
        if (!r.ok) return show(r);
        show(r, "<h3>Spread cost</h3>" + kv("Spread per share", money(r.spread)) + kv("Spread as % of midpoint", pct(r.spreadPct, 2)) + kv("Cost to buy at the ask", money(r.costToBuy)) + kv("Round-trip spread cost (buy at ask, sell at bid)", money(r.roundTrip)));
      },
      inflation: function () {
        var r = E.inflation(val("amount"), val("rate"), val("years"));
        if (!r.ok) return show(r);
        show(r, "<h3>Effect of " + pct(E.num(val("rate")), 2) + " inflation over " + E.num(val("years")) + " years</h3>" + kv("Future cost of what " + money(E.num(val("amount"))) + " buys today", money(r.futureCost)) + kv("What " + money(E.num(val("amount"))) + " would buy then, in today's money", money(r.purchasingPower)) + kv("Purchasing power lost", pct(r.lostPct)));
      }
    };

    document.addEventListener("DOMContentLoaded", function () {
      var form = document.querySelector("form[data-calc]");
      if (form) {
        form.addEventListener("submit", function (ev) {
          ev.preventDefault();
          var h = handlers[form.getAttribute("data-calc")];
          if (h) h();
        });
        var reset = form.querySelector("[data-reset]");
        if (reset) reset.addEventListener("click", function () { form.reset(); var b = $("results"); if (b) { b.hidden = true; b.innerHTML = ""; } });
      }

      // Checklists and worksheets: progress + save in this browser only
      var checks = document.querySelectorAll("[data-checklist] input[type=checkbox]");
      var fields = document.querySelectorAll("[data-save] input:not([type=checkbox]), [data-save] textarea, [data-save] select");
      var key = "tf:" + location.pathname;
      function store() { try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) { return {}; } }
      function save() {
        var data = {};
        checks.forEach(function (c, i) { data["c" + i] = c.checked; });
        fields.forEach(function (f) { data["f:" + f.id] = f.value; });
        try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {}
      }
      function progress() {
        if (!checks.length) return;
        var done = 0;
        checks.forEach(function (c) { if (c.checked) done++; });
        var bar = $("check-progress-bar"), txt = $("check-progress-text");
        if (bar) bar.style.width = (done / checks.length * 100).toFixed(0) + "%";
        if (txt) txt.textContent = done + " of " + checks.length + " done";
      }
      if (checks.length || fields.length) {
        var saved = store();
        checks.forEach(function (c, i) { if (saved["c" + i]) c.checked = true; c.addEventListener("change", function () { save(); progress(); }); });
        fields.forEach(function (f) { if (saved["f:" + f.id] !== undefined) f.value = saved["f:" + f.id]; f.addEventListener("input", save); });
        progress();
        var clr = $("clear-saved");
        if (clr) clr.addEventListener("click", function () {
          checks.forEach(function (c) { c.checked = false; });
          fields.forEach(function (f) { f.value = ""; });
          try { localStorage.removeItem(key); } catch (e) {}
          progress();
        });
      }
      var pr = document.querySelectorAll("[data-print]");
      pr.forEach(function (b) { b.addEventListener("click", function () { window.print(); }); });
    });
  })();
}
