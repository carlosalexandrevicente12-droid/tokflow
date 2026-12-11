using System.Windows;

namespace TokFlow.Windows;

public partial class CadastroWindow : Window
{
    public Cadastro? Result { get; private set; }
    public CadastroWindow(int count)
    {
        InitializeComponent();
        Counter.Text = $"Cadastro manual · {count}/60 registrados";
        Owner = Application.Current.MainWindow;
    }
    private void Cancel_Click(object sender, RoutedEventArgs e) => DialogResult = false;
    private void Save_Click(object sender, RoutedEventArgs e)
    {
        if (string.IsNullOrWhiteSpace(NameBox.Text) || string.IsNullOrWhiteSpace(UserBox.Text))
        { ErrorText.Text = "Preencha nome e usuário."; return; }
        Result = new Cadastro(NameBox.Text.Trim(), UserBox.Text.Trim().TrimStart('@'), UrlBox.Text.Trim(), CategoryBox.Text.Trim(), NotesBox.Text.Trim(), DateTime.Now);
        DialogResult = true;
    }
}
