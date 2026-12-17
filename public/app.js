const $ = (id) => document.getElementById(id);
$("year").textContent = new Date().getFullYear();

function renderResult(title, detail, tag = "INVENTORY") {
  $("inventory-result").innerHTML = "";
  const icon = document.createElement("div");
  icon.className = "result-icon";
  icon.textContent = "⌁";
  const copy = document.createElement("div");
  const heading = document.createElement("b");
  heading.textContent = title;
  const paragraph = document.createElement("p");
  paragraph.textContent = detail;
  copy.append(heading, paragraph);
  const badge = document.createElement("span");
  badge.className = "result-tag";
  badge.textContent = tag;
  $("inventory-result").append(icon, copy, badge);
}

$("check-stock").addEventListener("click", async () => {
  const button = $("check-stock");
  const params = new URLSearchParams({
    locale: $("locale").value,
    duration: $("duration").value,
    carrier: $("carrier").value,
    instant: "false"
  });
  button.disabled = true;
  button.textContent = "Checking…";
  renderResult("Checking supplier inventory", "Please wait while the availability check completes.", "PLEASE WAIT");
  try {
    const response = await fetch(`/api/inventory?${params}`, { headers: { accept: "application/json" } });
    const data = await response.json();
    if (!response.ok || data.success === false) throw new Error(data.error || "Inventory check failed.");
    const count = Number(data.inventory || 0);
    if (data.mock) {
      renderResult("Demo mode — no live stock lookup", "Mock mode is enabled. No inventory is being claimed or reserved. Configure the supplier connection to query live stock.", "MOCK MODE");
    } else if (count > 0) {
      renderResult(`${count} number option(s) reported`, "Supplier inventory currently reports stock. This is not a reservation; final availability must be reconfirmed during fulfillment.", "NOT RESERVED");
    } else {
      renderResult("No inventory currently reported", "The supplier returned zero available numbers for this selection. Try another duration or region later.", "OUT OF STOCK");
    }
  } catch (error) {
    renderResult("Could not check inventory", error.message, "TRY AGAIN");
  } finally {
    button.disabled = false;
    button.innerHTML = 'Check inventory <span>→</span>';
  }
});

$("carrier").addEventListener("change", () => {
  if ($("carrier").value === "US4") {
    $("locale").value = "US";
    $("duration").value = "oneMonth";
    [...$("duration").options].forEach(option => {
      option.disabled = !["oneMonth", "threeMonths"].includes(option.value);
    });
  } else {
    [...$("duration").options].forEach(option => option.disabled = false);
  }
});
$("duration").addEventListener("change", () => {
  if ($("carrier").value === "US4" && !["oneMonth", "threeMonths"].includes($("duration").value)) {
    $("duration").value = "oneMonth";
  }
});
