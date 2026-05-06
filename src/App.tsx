import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
  ArcElement,
  Chart as ChartJS,
  CategoryScale,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { Doughnut, Line } from "react-chartjs-2";
import "./App.css";
import { supabase } from "./supabaseClient";

ChartJS.register(
  ArcElement,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  Legend
);

type Expense = {
  id: number;
  title: string;
  amount: number;
  category: string;
  created_at: string;
};

type Notification = {
  id: number;
  message: string;
  detail: string;
  type: "success" | "error" | "info";
};

const defaultCategories = ["Food", "Transport", "Shopping", "Bills", "Other"];
const categoryColors = [
  "#22c55e",
  "#3b82f6",
  "#f59e0b",
  "#ef4444",
  "#a855f7",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
];

function App() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Food");
  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    const savedCategories = localStorage.getItem("expenseTrackerCategories");
    return savedCategories ? JSON.parse(savedCategories) : [];
  });
  const [newCategory, setNewCategory] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showCategoryChart, setShowCategoryChart] = useState(true);
  const [showMonthlyChart, setShowMonthlyChart] = useState(true);
  const [showTotalBox, setShowTotalBox] = useState(true);
  const [showFloatingTotal, setShowFloatingTotal] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshProgress, setRefreshProgress] = useState(0);
  const [refreshStatus, setRefreshStatus] = useState<"loading" | "success" | "error">(
    "loading"
  );
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const progressTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const totalBoxRef = useRef<HTMLDivElement | null>(null);
  const categories = Array.from(
    new Set([
      ...defaultCategories,
      ...customCategories,
      ...expenses.map((exp) => exp.category).filter(Boolean),
    ])
  );
  const totalExpenses = expenses.reduce((sum, exp) => sum + Number(exp.amount), 0);
  const filteredExpenses = expenses.filter((exp) =>
    exp.title.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const categoryTotals = expenses.reduce<Record<string, number>>((totals, exp) => {
    const expenseCategory = exp.category || "Other";
    totals[expenseCategory] = (totals[expenseCategory] || 0) + Number(exp.amount);
    return totals;
  }, {});
  const pieChartData = {
    labels: Object.keys(categoryTotals),
    datasets: [
      {
        label: "Spending by Category",
        data: Object.values(categoryTotals),
        backgroundColor: Object.keys(categoryTotals).map(
          (_, index) => `${categoryColors[index % categoryColors.length]}22`
        ),
        borderColor: Object.keys(categoryTotals).map(
          (_, index) => categoryColors[index % categoryColors.length]
        ),
        borderWidth: 3,
        hoverOffset: 8,
      },
    ],
  };
  const pieChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "68%",
    plugins: {
      legend: {
        position: "bottom" as const,
      },
    },
  };
  const monthlyTotals = expenses.reduce<Record<string, number>>((totals, exp) => {
    const date = new Date(exp.created_at);
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

    totals[monthKey] = (totals[monthKey] || 0) + Number(exp.amount);
    return totals;
  }, {});
  const monthlyKeys = Object.keys(monthlyTotals).sort();
  const monthlyLabels = monthlyKeys.map((monthKey) => {
    const [year, month] = monthKey.split("-");
    return new Date(Number(year), Number(month) - 1).toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
  });
  const lineChartData = {
    labels: monthlyLabels,
    datasets: [
      {
        label: "Monthly Spending",
        data: monthlyKeys.map((monthKey) => monthlyTotals[monthKey]),
        borderColor: "#1565c0",
        backgroundColor: "#1565c0",
        pointBackgroundColor: "#ffffff",
        pointBorderColor: "#1565c0",
        pointBorderWidth: 2,
        pointRadius: 4,
        tension: 0.3,
      },
    ],
  };
  const lineChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom" as const,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
      },
    },
  };
  const formatCurrency = (value: number) =>
    value.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
    });
  const formatDate = (dateValue: string) =>
    new Date(dateValue).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const formatDateTime = () =>
    new Date().toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    });
  const showNotification = (
    message: string,
    detail: string,
    type: Notification["type"] = "success"
  ) => {
    const id = Date.now() + Math.random();
    setNotifications((currentNotifications) => [
      { id, message, detail, type },
      ...currentNotifications.slice(0, 3),
    ]);

    window.setTimeout(() => {
      setNotifications((currentNotifications) =>
        currentNotifications.filter((notification) => notification.id !== id)
      );
    }, 4200);
  };
  const getCategoryColor = (expenseCategory: string) => {
    const categoryIndex = categories.indexOf(expenseCategory);
    return categoryColors[Math.max(categoryIndex, 0) % categoryColors.length];
  };
  const addCategory = () => {
    const trimmedCategory = newCategory.trim();

    if (!trimmedCategory || categories.includes(trimmedCategory)) return;

    const updatedCategories = [...customCategories, trimmedCategory];
    setCustomCategories(updatedCategories);
    localStorage.setItem("expenseTrackerCategories", JSON.stringify(updatedCategories));
    setCategory(trimmedCategory);
    setNewCategory("");
    showNotification("Category added!", trimmedCategory);
  };
  const clearRefreshTimers = () => {
    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }

    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };
  const finishRefresh = (status: "success" | "error") => {
    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }

    setRefreshProgress(100);
    setRefreshStatus(status);

    hideTimerRef.current = window.setTimeout(() => {
      setIsRefreshing(false);
      setRefreshProgress(0);
    }, 850);
  };

  // Fetch expenses from Supabase
  const fetchExpenses = async (showRefreshNotification = false) => {
    console.log("Connecting to Supabase: fetching expenses...");
    clearRefreshTimers();
    setIsRefreshing(true);
    setRefreshStatus("loading");
    setRefreshProgress(5);

    progressTimerRef.current = window.setInterval(() => {
      setRefreshProgress((currentProgress) =>
        currentProgress >= 88 ? currentProgress : currentProgress + 7
      );
    }, 180);

    const fetchStartedAt = Date.now();
    const { data, error } = await supabase
      .from("expenses")
      .select("*")
      .order("created_at", { ascending: false });
    const elapsedTime = Date.now() - fetchStartedAt;
    const minimumVisibleTime = 900;

    if (elapsedTime < minimumVisibleTime) {
      await new Promise((resolve) =>
        window.setTimeout(resolve, minimumVisibleTime - elapsedTime)
      );
    }

    if (error) {
      console.log("Error fetching data:", error);
      finishRefresh("error");
      if (showRefreshNotification) {
        showNotification("Refresh failed", formatDateTime(), "error");
      }
    } else {
      console.log("Fetched expenses from Supabase:", data);
      setExpenses(data || []);
      finishRefresh("success");
      if (showRefreshNotification) {
        showNotification("Successfully refreshed DB", formatDateTime());
      }
    }
  };

  useEffect(() => {
    fetchExpenses();

    const channel = supabase
      .channel("expenses-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expenses" },
        (payload) => {
          console.log("Realtime change received from Supabase:", payload);
          fetchExpenses();
        }
      )
      .subscribe((status) => {
        console.log("Supabase realtime subscription status:", status);
      });

    return () => {
      clearRefreshTimers();
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!showTotalBox || !totalBoxRef.current) {
      setShowFloatingTotal(false);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowFloatingTotal(!entry.isIntersecting);
      },
      { threshold: 0 }
    );

    observer.observe(totalBoxRef.current);

    return () => {
      observer.disconnect();
    };
  }, [showTotalBox]);

  // Add Expense
  const addExpense = async () => {
    if (!title || !amount) return;

    console.log("Connecting to Supabase: adding expense...", {
      title,
      amount: Number(amount),
      category,
    });

    const { error } = await supabase.from("expenses").insert([
      {
        title,
        amount: Number(amount),
        category,
      },
    ]);

    if (error) {
      console.log("Error adding expense:", error);
      showNotification("Add failed", "The expense was not saved.", "error");
    } else {
      console.log("Expense added successfully. Refreshing expenses list...");
      showNotification("Successfully added!", `${title} was saved.`);
      setTitle("");
      setAmount("");
      setCategory("Food");
      setShowAddExpense(false);
      fetchExpenses();
    }
  };

  // Delete Expense
  const deleteExpense = async (id: number) => {
    console.log("Connecting to Supabase: deleting expense...", { id });
    const { error } = await supabase.from("expenses").delete().eq("id", id);

    if (error) {
      console.log("Error deleting expense:", error);
      showNotification("Delete failed", "The expense was not removed.", "error");
    } else {
      console.log("Expense deleted successfully. Refreshing expenses list...");
      showNotification("Successfully deleted!", `Expense #${id} was removed.`);
      fetchExpenses();
    }
  };

  return (
    <div className={`appShell ${theme}`}>
      <div className="container">
      <header className="pageHeader">
        <div>
          <p className="eyebrow">Supabase Expense Tracker</p>
          <h2>Expense Tracker</h2>
        </div>
        <div className="headerActions">
          <button className="toggleButton" onClick={() => fetchExpenses(true)}>
            Refresh DB
          </button>
          <button
            className="toggleButton"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          >
            {theme === "light" ? "Dark" : "Light"} Mode
          </button>
          <button
            className="toggleButton"
            onClick={() => setShowTotalBox(!showTotalBox)}
          >
            {showTotalBox ? "Hide Total" : "Show Total"}
          </button>
          {showTotalBox && (
            <div className="totalBox headerTotalBox" ref={totalBoxRef}>
              <span>Total Expenses</span>
              <strong>{formatCurrency(totalExpenses)}</strong>
            </div>
          )}
        </div>
      </header>

      <div className={`loadingSlot ${isRefreshing ? "active" : ""}`}>
        <div className={`loadingBar ${refreshStatus}`}>
          <div className="loadingFill" style={{ width: `${refreshProgress}%` }} />
          <span>
            {refreshStatus === "loading" && `${refreshProgress}%`}
            {refreshStatus === "success" && "Success!"}
            {refreshStatus === "error" && "Error"}
          </span>
        </div>
      </div>

      <section className={`addPanel ${showAddExpense ? "open" : ""}`}>
        <button
          className="addPanelTrigger"
          onClick={() => setShowAddExpense(!showAddExpense)}
        >
          <span>Add Expense</span>
          <span>{showAddExpense ? "Close" : "Open"}</span>
        </button>

        <div className={`expandArea ${showAddExpense ? "expanded" : ""}`}>
          <div className="formRow">
            <input
              type="text"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <input
              type="number"
              placeholder="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />

            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button onClick={addExpense}>Save Expense</button>
          </div>
        </div>
      </section>

      <section className="categoryManager">
        <div className="categoryHeader">
          <span>Categories</span>
          <div className="categoryChips">
            {categories.map((cat) => (
              <button
                className={`categoryChip ${category === cat ? "active" : ""}`}
                key={cat}
                onClick={() => setCategory(cat)}
                style={
                  {
                    "--category-color": getCategoryColor(cat),
                  } as CSSProperties
                }
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
        <div className="categoryForm">
          <input
            type="text"
            placeholder="New category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
          />
          <button onClick={addCategory}>Add</button>
        </div>
      </section>

      <div className="chartToggles">
        <button
          className="toggleButton"
          onClick={() => setShowCategoryChart(!showCategoryChart)}
        >
          {showCategoryChart ? "Hide" : "Show"} Category Chart
        </button>
        <button
          className="toggleButton"
          onClick={() => setShowMonthlyChart(!showMonthlyChart)}
        >
          {showMonthlyChart ? "Hide" : "Show"} Monthly Chart
        </button>
      </div>

      <div
        className={`chartsGrid ${
          showCategoryChart && showMonthlyChart ? "" : "singleChart"
        } ${!showCategoryChart && !showMonthlyChart ? "allHidden" : ""}`}
      >
        <section className={`chartPanel chartMotion ${showCategoryChart ? "visible" : ""}`}>
          <div className="panelHeader">
            <h3>Category Summary</h3>
          </div>
          <div className="chartFrame doughnutFrame">
            {expenses.length > 0 ? (
              <Doughnut data={pieChartData} options={pieChartOptions} />
            ) : (
              <p>No expenses to chart.</p>
            )}
          </div>
        </section>

        <section className={`chartPanel chartMotion ${showMonthlyChart ? "visible" : ""}`}>
          <div className="panelHeader">
            <h3>Monthly Spending</h3>
          </div>
          <div className="chartFrame lineFrame">
            {expenses.length > 0 ? (
              <Line data={lineChartData} options={lineChartOptions} />
            ) : (
              <p>No monthly spending to chart.</p>
            )}
          </div>
        </section>
      </div>

      <section className="expenseSection">
        <div className="listHeader">
          <div>
            <h3>Expenses</h3>
            <p>
              Showing {filteredExpenses.length} of {expenses.length}
            </p>
          </div>
          <input
            className="searchInput"
            type="text"
            placeholder="Search by title"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {/* EXPENSE LIST */}
        <ul className="expenseList">
          {filteredExpenses.map((exp) => (
            <li
              className="expenseItem"
              key={exp.id}
              style={
                {
                  "--category-color": getCategoryColor(exp.category),
                } as CSSProperties
              }
            >
              <div>
                <strong>{exp.title}</strong>
                <span>{formatDate(exp.created_at)}</span>
              </div>
              <span className="categoryBadge">{exp.category}</span>
              <strong className="expenseAmount">{formatCurrency(Number(exp.amount))}</strong>
              <button className="deleteButton" onClick={() => deleteExpense(exp.id)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      </section>

      <footer className="footer">
        &copy; Rodrick Zapanta - Rutgers MBS
      </footer>
      </div>

      <div className="notificationStack">
        {notifications.map((notification) => (
          <div className={`notification ${notification.type}`} key={notification.id}>
            <strong>{notification.message}</strong>
            <span>{notification.detail}</span>
          </div>
        ))}
      </div>

      {showTotalBox && showFloatingTotal && (
        <div className="totalBox floatingTotalBox">
          <button className="totalMinimize" onClick={() => setShowTotalBox(false)}>
            Hide
          </button>
          <span>Total Expenses</span>
          <strong>{formatCurrency(totalExpenses)}</strong>
        </div>
      )}
    </div>
  );
}

export default App;
