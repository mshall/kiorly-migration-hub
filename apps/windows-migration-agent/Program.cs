using System.Windows;

namespace Kiorly.Migration.Agent;

/// <summary>
/// Scaffold entry — not production-signed. Enrollment and extraction land in later waves.
/// </summary>
public partial class App : Application
{
    [STAThread]
    public static void Main()
    {
        var app = new App();
        app.Startup += (_, _) =>
        {
            var window = new Window
            {
                Title = "Kiorly Migration Agent (scaffold)",
                Width = 720,
                Height = 480,
                Content = new System.Windows.Controls.TextBlock
                {
                    Text = "Kiorly Migration Agent — scaffold only.\nNot for production healthcare environments.\nRequires signed release + job enrollment.",
                    Margin = new Thickness(24),
                    TextWrapping = TextWrapping.Wrap,
                },
            };
            window.Show();
        };
        app.Run();
    }
}
