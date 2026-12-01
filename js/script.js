// DOM ELEMENTS
// V3 - jQuery $() is used instead of document.getElementById
const billForm = $("#billForm");
const billTableBody = $("#billTableBody");
const clearAllButton = $("#clearAll");
const totalAmount = $("#totalAmount");
const billNameField = $("#billName");
const billAmountField = $("#amountName");

// V3 - New elements: search field, alert box and delete modal
const searchField = $("#searchBill");
const formAlert = $("#formAlert");
const confirmModal = new bootstrap.Modal("#confirmModal");

// V3 - Remembers which bill the user wants to delete
let indexToDelete = null;

// V3 - Chart objects, saved so they can be destroyed before redrawing
let countryChart = null;
let currencyChart = null;

// V3 - Exchange rate of the selected country (null until it has loaded)
let currentRate = null;

// Retrieve bills from LocalStorage (JSON)
function getBills() {
    const data = localStorage.getItem("bills");
    return data ? JSON.parse(data) : [];
}

// Save bills to LocalStorage (JSON)
function saveBills(bills) {
    localStorage.setItem("bills", JSON.stringify(bills));
}

// V3 - Show an error message in the Bootstrap alert
function showError(message) {
    formAlert.text(message).removeClass("d-none");
}

// Display bills in the table
function displayBills() {

    // V3 - jQuery empties the table body (the header row stays)
    billTableBody.empty();

    const bills = getBills();
    let total = 0;

    bills.forEach((bill, index) => {

        // V3 - Create the row with jQuery
        const row = $("<tr>");

        // V3 - .text() inserts user input safely as plain text, not HTML
        // Bill name
        row.append($("<td>").text(bill.name));

        // NEW FEATURE - COUNTRY
        row.append($("<td>").text(bill.country || "-"));

        // NEW  FEATURE - CURRENCY
        row.append($("<td>").text(bill.currency || "-"));

        // ORIGINAL AMOUNT
        row.append($("<td>").text(
            `${Number(bill.originalAmount ?? bill.amount).toFixed(2)} ${bill.currency || ""}`
        ));

        // CONVERTED AMOUNT IN EUR
        row.append($("<td>").text(
            bill.convertedAmount != null
                ? `${Number(bill.convertedAmount).toFixed(2)} EUR`
                : "-"
        ));

        // Date
        row.append($("<td>").text(bill.date));

        const isPaid = bill.status === "paid";

        // V3 - Status badge built with jQuery
        const badge = $("<span>")
            .addClass(isPaid ? "paid" : "unpaid")
            .text(isPaid ? "Paid" : "Unpaid");

        row.append($("<td>").append(badge));

        // V3 - Buttons no longer use onclick. The bill index is stored in data-index
        const payButton = $("<button>")
            .attr("type", "button")
            .addClass("action-paid")
            .attr("data-index", index)
            .text(isPaid ? "Paid" : "Mark as Paid")
            .prop("disabled", isPaid);

        const deleteButton = $("<button>")
            .attr("type", "button")
            .addClass("action-delete")
            .attr("data-index", index)
            .text("Delete");

        row.append($("<td>").append(payButton, deleteButton));

        billTableBody.append(row);

        total += Number(bill.convertedAmount ?? bill.amount);

    });

    totalAmount.text(total.toFixed(2));

    // V3 - Keep the search filter and the charts up to date
    filterBills();
    updateCharts(bills);

}

// V3 - SEARCH FEATURE: show only rows that match the search text
function filterBills() {

    const searchText = searchField.val().trim().toLowerCase();

    billTableBody.find("tr").each(function () {

        // V3 - Search only the name, country and currency columns
        const rowText = $(this)
            .children("td")
            .slice(0, 3)
            .text()
            .toLowerCase();

        $(this).toggle(rowText.includes(searchText));

    });
}

// V3 - CHART.JS: add up the EUR amounts by country or by currency
function sumBy(bills, key) {

    const totals = {};

    bills.forEach(bill => {

        const label = bill[key] || "Unknown";
        const value = Number(bill.convertedAmount ?? bill.amount);

        totals[label] = (totals[label] || 0) + value;

    });

    return totals;
}

// V3 - CHART.JS: draw one pie chart
function createPieChart(canvasId, totals) {

    const values = Object.values(totals);
    const sum = values.reduce((a, b) => a + b, 0);

    // V3 - Labels show the percentage share, for example "Finland 48%"
    const labels = Object.keys(totals).map(
        name => `${name} ${Math.round(totals[name] / sum * 100)}%`
    );

    return new Chart($(`#${canvasId}`)[0], {
        type: "pie",
        data: {
            labels: labels,
            datasets: [{
                label: "EUR",
                data: values.map(value => Number(value.toFixed(2)))
            }]
        }
    });
}

// V3 - CHART.JS: redraw both charts whenever the bills change
function updateCharts(bills) {

    // V3 - An old chart must be destroyed before the canvas is reused
    if (countryChart) {
        countryChart.destroy();
        countryChart = null;
    }

    if (currencyChart) {
        currencyChart.destroy();
        currencyChart = null;
    }

    const hasBills = bills.length > 0;

    $("#charts").toggleClass("d-none", !hasBills);
    $("#noChartData").toggleClass("d-none", hasBills);

    if (hasBills) {
        countryChart = createPieChart("countryChart", sumBy(bills, "country"));
        currencyChart = createPieChart("currencyChart", sumBy(bills, "currency"));
    }
}

// Add bill (with validation + automatic date)
// V3 - jQuery event listener for the form
billForm.on("submit", function (event) {
    event.preventDefault();

    billNameField.removeClass("invalid");
    billAmountField.removeClass("invalid");
    formAlert.addClass("d-none");

    const name = billNameField.val().trim();
    const amount = parseFloat(billAmountField.val());

    if (name.length < 2) {
        billNameField.addClass("invalid").trigger("focus");
        // V3 - Bootstrap alert replaces alert()
        showError("Bill name must contain at least 2 characters.");
        return;
    }

    if (isNaN(amount) || amount <= 0) {
        billAmountField.addClass("invalid").trigger("focus");
        showError("Amount must be a positive number.");
        return;
    }

    // V3 - Do not save a bill before the exchange rate is available
    if (currentRate === null) {
        showError("The exchange rate is not available yet. Wait a moment or choose the country again.");
        return;
    }

    const today = new Date().toLocaleDateString();

    const bills = getBills();
    bills.push({
        name: name,

        // NEW FEATURE - COUNTRY SELECTED
        country: $("#countryName").text(),

        // NEW FEATURE - ORIGINAL CURRENCY CODE
        currency: $("#sourceCurrency").text(),

        // NEW FEATURE - ORIGINAL AMOUNT ENTERED BY USER
        amount: amount,

        // NEW FEATURE - CONVERTED AMOUNT IN EUR
        // V3 - Uses the unrounded rate, so small currency values stay accurate
        convertedAmount: amount * currentRate,

        status: "unpaid",
        date: today
    });

    saveBills(bills);
    displayBills();
    billForm[0].reset();

    // V3 - Also clear the country and exchange rate cards
    clearCountryInfo();
});

// Mark bill as paid
function markAsPaid(index) {
    const bills = getBills();
    bills[index].status = "paid";
    saveBills(bills);
    displayBills();
}

// Delete bill
function deleteBill(index) {
    const bills = getBills();
    bills.splice(index, 1);
    saveBills(bills);
    displayBills();
}

// V3 - Delegated listeners: they also work for rows added later
billTableBody.on("click", ".action-paid", function () {
    markAsPaid(Number($(this).attr("data-index")));
});

// V3 - BOOTSTRAP MODAL: ask for confirmation before deleting
billTableBody.on("click", ".action-delete", function () {

    indexToDelete = Number($(this).attr("data-index"));

    const bill = getBills()[indexToDelete];

    $("#confirmText").text(`Delete the bill "${bill.name}"?`);

    confirmModal.show();

});

// V3 - The bill is deleted only after the user confirms
$("#confirmDelete").on("click", function () {

    if (indexToDelete !== null) {
        deleteBill(indexToDelete);
        indexToDelete = null;
    }

    confirmModal.hide();

});

// Clear all bills
// V3 - jQuery event listener
clearAllButton.on("click", function () {
    localStorage.removeItem("bills");
    displayBills();
});

// V3 - jQuery event listener for the search field
searchField.on("input", filterBills);

//NEW FEATURES ADDITIONS START HERE!

// NEW FEATURE - REST COUNTRIES DOM ELEMENTS
// V3 - Selected with jQuery
const countrySelect = $("#countrySelect");
const countryFlag = $("#countryFlag");
const countryNameDisplay = $("#countryName");
const countryCapital = $("#countryCapital");
const countryCurrency = $("#countryCurrency");
const sourceCurrency = $("#sourceCurrency");
const exchangeRateDisplay = $("#exchangeRate");

// NEW FEATURE - LOAD COUNTRIES INTO DROPDOWN
const API_KEY = "rc_live_bf874cf2f9cb4e659c95c18cde11cc17";

// V3 - Empty the country and exchange rate cards
function clearCountryInfo() {
    currentRate = null;
    countryFlag.attr("src", "").addClass("d-none");
    countryNameDisplay.text("");
    countryCapital.text("");
    countryCurrency.text("");
    sourceCurrency.text("-");
    exchangeRateDisplay.text("-");
}

// V3 - jQuery AJAX replaces fetch()
// V3 - The API returns max 100 countries at a time, so "offset" loads the next pages
function loadCountries(offset = 0, names = []) {

    $.ajax({
        url: "https://api.restcountries.com/countries/v5",
        method: "GET",
        data: {
            limit: 100,
            offset: offset,
            response_fields: "names.common"
        },
        headers: {
            Authorization: `Bearer ${API_KEY}`
        },
        success: function (data) {

            const countries =
                data.data.objects;

            countries.forEach(country => names.push(country.names.common));

            // V3 - A full page means there may be more countries
            if (countries.length === 100) {
                loadCountries(offset + 100, names);
                return;
            }

            // V3 - Sort alphabetically and add the options with jQuery
            names.sort((a, b) => a.localeCompare(b));

            names.forEach(name => {
                countrySelect.append(
                    $("<option>").val(name).text(name)
                );
            });

        },
        error: function (xhr) {

            console.error(
                "Error loading countries:",
                xhr.status
            );

            showError("Could not load the country list. Please try again later.");

        }
    });
}


// NEW FEATURE - DISPLAY COUNTRY INFORMATION
// V3 - Uses jQuery AJAX and jQuery DOM manipulation
function displayCountryInfo(countryName) {

    $.ajax({
        url: `https://api.restcountries.com/countries/v5/names.common/${encodeURIComponent(countryName)}`,
        method: "GET",
        headers: {
            Authorization: `Bearer ${API_KEY}`
        },
        success: function (result) {

            // V3 - Ignore an old answer if the user already changed the country
            if (countrySelect.val() !== countryName) {
                return;
            }

            const country =
                result.data.objects[0];

            if (!country) {
                showError("No information found for this country.");
                return;
            }

            countryNameDisplay.text(country.names.common);

            // V3 - ?. avoids an error if a country has no capital or currency
            countryCapital.text(country.capitals?.[0]?.name || "N/A");

            const currencyCode =
                country.currencies?.[0]?.code;

            countryCurrency.text(currencyCode || "N/A");

            sourceCurrency.text(currencyCode || "-");

            if (
                country.flag &&
                country.flag.url_png
            ) {

                countryFlag
                    .attr("src", country.flag.url_png)
                    .removeClass("d-none");

            }

            if (currencyCode) {
                getExchangeRate(currencyCode, countryName);
            } else {
                showError("This country has no currency information.");
            }

        },
        error: function (xhr) {

            console.error(
                "Error displaying country information:",
                xhr.status
            );

            showError("Could not load the country information.");

        }
    });
}

// NEW FEATURE - FETCH EXCHANGE RATE FROM FRANKFURTER API
// V3 - Uses the Axios library instead of fetch()
function getExchangeRate(currencyCode, countryName) {

    if (currencyCode === "EUR") {

        currentRate = 1;

        exchangeRateDisplay.text("1.0000");

        return;

    }

    axios.get(`https://api.frankfurter.dev/v2/rate/${currencyCode}/EUR`)
        .then(response => {

            // V3 - Ignore an old answer if the user already changed the country
            if (countrySelect.val() !== countryName) {
                return;
            }

            console.log("FRANKFURTER DATA:", response.data);

            currentRate = Number(response.data.rate);

            // V3 - 6 significant digits, so very small rates do not show as 0.0000
            exchangeRateDisplay.text(currentRate.toPrecision(6));

        })
        .catch(error => {

            console.error(
                "Error loading exchange rate:",
                error
            );

            if (countrySelect.val() === countryName) {
                showError(`No exchange rate available for ${currencyCode}.`);
            }

        });
}

// NEW FEATURE - COUNTRY DROPDOWN EVENT LISTENER
// V3 - jQuery event listener
countrySelect.on("change", function () {

    // V3 - Remove old data first, so the previous rate is never reused
    clearCountryInfo();
    formAlert.addClass("d-none");

    if (countrySelect.val()) {

        displayCountryInfo(
            countrySelect.val()
        );

    }

});

// NEW FEATURE - LOAD COUNTRIES WHEN PAGE STARTS
// V3 - jQuery "document ready" replaces window.onload
$(function () {

    displayBills();

    loadCountries();

});